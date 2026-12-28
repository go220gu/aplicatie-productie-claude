"use client";
import { mergeMachineTagEdits } from '@/lib/workflowMachineSync';
import { workflowRequest, signalWorkflow } from '@/lib/workflowClient';
import { useAppFeature } from '@/context/AppFeaturesProvider';
import useManualSave from '@/hooks/useManualSave';
import useUnsavedChanges from '@/hooks/useUnsavedChanges';
import SaveFeedback from '@/components/ui/SaveFeedback';
import OrderSheetTabs, { OrderSheetPanel, orderSheetText, useOrderSheetSection } from '@/components/OrderSheetTabs';
import ProductionReadiness from '@/components/ProductionReadiness';
import OrderSheetTutorial from '@/components/OrderSheetTutorial';
import { allowAppNavigation } from '@/lib/saveFeedback';
import React, { useState, useEffect, useRef } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link'; 
import { adresaComanda, converteste, esteCerere, totaluriOferta, type Moneda } from '@/lib/comercial';
import pb from '@/lib/pocketbase';
import Sidebar from "@/components/Sidebar";
import { usePermissions } from "@/hooks/usePermissions"; 

import ArticoleComanda from "@/components/comercial/ArticoleComanda";
import CosturiComanda from "@/components/comercial/CosturiComanda";
import TermenComanda from "@/components/comercial/TermenComanda";
import FluxMic, { type StareFlux } from "@/components/comercial/FluxMic";
import LivrariComanda from "@/components/comercial/LivrariComanda";
import EstimareComanda from "@/components/comercial/EstimareComanda";
import PreturiArticole, { CampuriPret, TotaluriArticole, vedePreturi } from "@/components/comercial/PreturiArticole";
import { CerePostcalcul } from "@/components/comercial/PostcalculMateriale";
import AlegeSerie, { NumarSerie } from "@/components/comercial/AlegeSerie";
import { useSerie } from "@/hooks/useSerie";
import { useSetariFirma } from "@/lib/setariFirma";
import { useAuth } from "@/context/AuthProvider";
import DosarComanda from "@/components/comercial/DosarComanda";
import Istoric from "@/components/comercial/Istoric";
import { comercial } from "@/lib/apel";
import { doarModificarile } from "@/lib/doarModificarile";
import TransformaInFerma from "./TransformaInFerma";
import ChatComanda from "./ChatComanda";
import OperatorReportsButton from "@/components/OperatorReportsButton";
import SmartTagInput from "@/components/SmartTagInput";
import { sendFromRule, sendSmartNotification, getLinkedUserIdsForTags, sendStatusNotificationRules } from '@/lib/notifications';
import { safeUnsubscribe } from '@/lib/pocketbase';
import Breadcrumbs from '@/components/Breadcrumbs';
import { useLanguage } from "@/context/LanguageContext";
import { findIbeeDuplicate, isIbeeDuplicateCheckSkipped } from '@/lib/ibeeIdRules';
import { collectDefaultPersoaneTags, parseComenziDefaults } from '@/lib/comenziDefaults';
import { readQuoteOrder, quoteOrderKey, quoteOrderDefaults, saveQuoteOrder, type QuoteOrderTransfer } from '@/lib/quickQuoteOrder';
import {surveysRequest} from '@/lib/surveysClient';
import {isSurveyOrderTitle,surveyOrderHiddenSections,surveyOrderRequirements} from '@/lib/surveyOrderMode';
import {isSurveyJob} from '@/lib/surveyJobs';
import {OrderSurveyLink} from '@/components/SurveyOrderLink';

import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib'; 
import { ExternalLink, UploadCloud, MapPin } from 'lucide-react';
import ReferinteVizualeViewer from './ReferinteVizualeViewer';
import ReferinteVizualeSortableList, { type ReferintaListItem } from '@/components/ReferinteVizualeSortableList';
import {
  appendReferintaUploadFields,
  getReferintaDisplayName,
  isReferintaVizualeFile,
  referinteVizualeAcceptAttr,
} from '@/lib/referinteVizualeFiles';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { AddressAutocomplete } from '@/components/AddressAutocomplete';
import { MapAddress } from '@/components/Harta';

import DatePicker, { registerLocale } from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import { ro } from 'date-fns/locale'; 
registerLocale('ro', ro);

// Ordinea referințelor: id simulare sau separator (pentru PDF și UI).
import type { OrderOption, OrderTag, SalesAgent } from '@/lib/orderListModel';
import type { RowInput } from 'jspdf-autotable';
import type { RecordModel } from 'pocketbase';

type SheetAgent = SalesAgent & { expand?: { tag_id?: { nume: string } } };
type SheetClient = { id: string; nume: string; info_extra?: unknown };
type ProductionPreset = { id: string; nume: string; tags_utilaje?: string[]; tags_persoane?: string[] };
type LinkedOperator = { id: string; nume?: string };
type SheetTag = OrderTag & { expand?: { linked_operators?: LinkedOperator | LinkedOperator[] } };
type Delivery = { termen_limita: string; client: string; titlu: string };
type DeliveryPart = { id: string; data: string; detalii: string };
type OfferLine = { id: number; denumire: string; descriere?: string; cantitate: number; um: string };
type ImportedLine = Omit<OfferLine, 'id' | 'cantitate'> & { cantitate: number | string };
type ReferenceFile = RecordModel & { imagine: string; nume_original?: string };
type PdfResource = { data: string; format: 'PNG' | 'JPEG'; isPdf: false } | { data: ArrayBuffer; format: 'PDF'; isPdf: true };
type OrderSnapshot = Partial<{
  status: string; prioritate: string; termenLimita: string; descriere: string; liniiCount: number;
  inProductie: boolean; tagsUtilaje: string[]; tagsPersoane: string[];
  infoLivrare: string; infoMontaj: string; montaj: boolean; livrareCurier: boolean;
}>;
const errorText = (error: unknown) => error instanceof Error ? error.message : String(error);

export type ReferintaOrderItem = string | { type: 'separator'; id: string; titlu: string };

// --- HELPERE ---
const cleanText = (str: string) => {
    if (!str) return "";
    return str.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
              .replace(/ă/g, "a").replace(/Ă/g, "A").replace(/â/g, "a").replace(/Â/g, "A")
              .replace(/î/g, "i").replace(/Î/g, "I").replace(/ș/g, "s").replace(/Ș/g, "S")
              .replace(/ț/g, "t").replace(/Ț/g, "T");
};

const parseRoDate = (roDateStr: string) => {
    if(!roDateStr) return "";
    try {
        const parts = roDateStr.split(' ').filter(p => p.trim() !== '' && p.trim() !== ',');
        const yearIndex = parts.findIndex(p => /^\d{4}$/.test(p));
        if (yearIndex === -1) return "";
        const yyyy = parts[yearIndex];
        const day = parts[yearIndex - 2];
        const monthName = parts[yearIndex - 1].toLowerCase();
        const months: Record<string, string> = { 'ianuarie': '01', 'februarie': '02', 'martie': '03', 'aprilie': '04', 'mai': '05', 'iunie': '06', 'iulie': '07', 'august': '08', 'septembrie': '09', 'octombrie': '10', 'noiembrie': '11', 'decembrie': '12' };
        const mm = months[monthName] || '01';
        const dd = day.length === 1 ? `0${day}` : day;
        return `${yyyy}-${mm}-${dd}`;
    } catch {return ""; }
};

/** Parsează "3.025,00 EUR" / "3025,50" / "3025.50" la număr (pentru câmp number în PB). */
const parseValoareToNumber = (str: string | number | null | undefined): number | undefined => {
    if (str == null || str === "") return undefined;
    if (typeof str === "number" && !Number.isNaN(str)) return str;
    const s = String(str).replace(/\s/g, "").replace(/^(eur|ron|usd)\s*/i, "").replace(/\s*(eur|ron|usd)$/i, "");
    let numStr: string;
    if (s.includes(",")) {
        numStr = s.replace(/\./g, "").replace(",", ".");
    } else {
        numStr = s;
    }
    const n = parseFloat(numStr);
    return Number.isNaN(n) ? undefined : n;
};

const fileToBase64 = (file: Blob): Promise<string> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = error => reject(error);
    });
};

const fetchResourceForPdf = async (url: string, type: 'image' | 'pdf'): Promise<PdfResource[]> => {
    try {
        const res = await fetch(url, { headers: { 'Authorization': pb.authStore.token } });
        const blob = await res.blob();
        
        if (type === 'image') {
            const base64 = await fileToBase64(blob);
            const format = blob.type === 'image/png' ? 'PNG' : 'JPEG';
            return [{ data: base64, format, isPdf: false }];
        }
        if (type === 'pdf') {
            const buffer = await blob.arrayBuffer();
            return [{ data: buffer, format: 'PDF', isPdf: true }];
        }
        return [];
    } catch (e) { console.warn("Fetch failed:", e); return []; }
};

// --- COMPONENTE UI ---
type StatusLed = 'nepornit' | 'oprit' | 'in_curs' | 'terminat';
const LED_KEYS: Record<StatusLed, string> = {
    'nepornit': 'led_nepornit',
    'oprit': 'led_blocat',
    'in_curs': 'led_in_lucru',
    'terminat': 'led_finalizat'
};
function AddressModalComanda({ type, value, onSave, onClose }: { type: 'livrare' | 'montaj'; value: string; onSave: (v: string) => void | Promise<void>; onClose: () => void }) {
    const [adresa, setAdresa] = useState(value);
    const [saving, setSaving] = useState(false);
    useEffect(() => { setAdresa(value); }, [type, value]);
    const handleSave = async () => {
        setSaving(true);
        try {
            await Promise.resolve(onSave(adresa.trim()));
            onClose();
        } catch (e) {
            console.error(e);
        } finally {
            setSaving(false);
        }
    };
    const title = type === 'montaj' ? 'Adresă montaj' : 'Adresă livrare';
    return (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg p-6" onClick={(e) => e.stopPropagation()}>
                <h3 className="font-bold text-slate-800 mb-4">{title}</h3>
                <label className="block text-sm font-medium text-slate-600 mb-1">Adresă</label>
                <AddressAutocomplete value={adresa} onChange={setAdresa} placeholder="Stradă, număr, localitate" className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mb-3" />
                <label className="block text-sm font-medium text-slate-600 mb-1">Previzualizare</label>
                <MapAddress address={adresa} onPunct={setAdresa} className="w-full h-40 rounded-xl border border-slate-200 mb-4" />
                <div className="flex gap-2">
                    <button type="button" onClick={handleSave} disabled={saving} className="flex-1 py-2 bg-teal-600 text-white rounded-lg font-medium text-sm disabled:opacity-50">Salvează</button>
                    <button type="button" onClick={onClose} className="flex-1 py-2 border rounded-lg">Anulare</button>
                </div>
            </div>
        </div>
    );
}

export default function DetaliiComanda() {
  const params=useParams(),router=useRouter(),survey=isSurveyJob(params.id);
  useEffect(()=>{if(survey)router.replace(`/relevee?id=${params.id}`);},[survey,params.id,router]);
  return survey?<p className="p-5">Se deschide releveul…</p>:<DetaliiComandaForm/>;
}
function DetaliiComandaForm() {
  const workflowMachinesEnabled = useAppFeature('operationDependencies');
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const comandaId = params.id as string;
  const esteComandaNoua = comandaId === 'noua';
  const { can, loading: permLoading, homePage } = usePermissions();
  const { t, locale } = useLanguage();
  const sheetText = orderSheetText(locale);
  const incarcatRef = useRef<Record<string, unknown> | null>(null);
  const { section: activeSection, setSection: setActiveSection } = useOrderSheetSection(comandaId);
  useEffect(() => { const s = searchParams.get('sectiune'); if (s === 'articole' || s === 'costuri' || s === 'fisiere') setActiveSection(s); }, [searchParams, comandaId, setActiveSection]);
  const accessLevel = can('fise_comanda'); 

  const [loading, setLoading] = useState(!esteComandaNoua);
  const [quoteTransfer, setQuoteTransfer] = useState<QuoteOrderTransfer | null>(null);
  const [quoteTransferNotice, setQuoteTransferNotice] = useState('');
  const [definitionsLoaded, setDefinitionsLoaded] = useState(false);
  const quoteTransferHandled = useRef('');
  const surveyTransferHandled=useRef('');
  const [saving, setSaving] = useState(false);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [dragActiveDetalii, setDragActiveDetalii] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerIndex, setViewerIndex] = useState(0); 
  const [mounted, setMounted] = useState(false);

  const [statusesList, setStatusesList] = useState<OrderOption[]>([]);
  const [prioritiesList, setPrioritiesList] = useState<OrderOption[]>([]);
  const [agentiList, setAgentiList] = useState<SheetAgent[]>([]);
  const [clientiList, setClientiList] = useState<SheetClient[]>([]);
  const [presetsList, setPresetsList] = useState<ProductionPreset[]>([]);
  const [allGlobalTags, setAllGlobalTags] = useState<SheetTag[]>([]);

  const [titlu, setTitlu] = useState("");
  const [client, setClient] = useState("");
  const [clientId, setClientId] = useState(""); 
  const [showClientSuggestions, setShowClientSuggestions] = useState(false);
  const [, setClientInfoExtra] = useState<unknown>(null);

  const [agentId, setAgentId] = useState("");
  const [status, setStatus] = useState(""); 
  const [prioritate, setPrioritate] = useState(""); 
  const [dataStart, setDataStart] = useState(""); 
  
  // DATEPICKER & HEATMAP
  const [termenLimitaDate, setTermenLimitaDate] = useState<Date | null>(null);
  const [tipDeadline, setTipDeadline] = useState("fix"); 
  const [deliveryHeatmap, setDeliveryHeatmap] = useState<Record<string, Delivery[]>>({});
  
  // TRANSE LIVRARE
  type Transa = { id: string; data: Date | null; detalii: string; };
  const [transeLivrare, setTranseLivrare] = useState<Transa[]>([]);

  const [inProductie, setInProductie] = useState(false); 
  const [esteFerma, setEsteFerma] = useState(false);
  const [ibeeId, setIbeeId] = useState("");
  const [ibeeLink, setIbeeLink] = useState("");
  const [valoareTotala, setValoareTotala] = useState("");
  const [monedaValoareTotala, setMonedaValoareTotala] = useState<string>("EUR");

  const [liniiOferta, setLiniiOferta] = useState<OfferLine[]>([]);
  const { user: contul } = useAuth(), firma = useSetariFirma(), vedePret = vedePreturi(contul?.roluri);
  // Prețurile nu intră în lista vizibilă tuturor: după creare se scriu pe articole, unde le văd numai vânzările și producția.
  const [preturi, setPreturi] = useState<Record<number, number>>({}), [monedaPret, setMonedaPret] = useState<Moneda | ''>('');
  const moneda: Moneda = monedaPret || firma?.moneda || 'RON', arePreturi = liniiOferta.some(l => preturi[l.id] > 0);
  const schimbaMoneda = (m: Moneda) => { if (arePreturi) { if (!firma?.curs) { alert('Completează cursul euro în Acasă sau în Setări generale, apoi schimbă moneda.'); return; } setPreturi(p => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, converteste(v, moneda, m, firma.curs)]))); } setMonedaPret(m); };
  const [cerPostcalcul, setCerPostcalcul] = useState(false), [arataPregatire, setArataPregatire] = useState(false), [estimareDeschisa, setEstimareDeschisa] = useState(false);
  const [numarComanda, setNumarComanda] = useState(""), [cerereRef, setCerereRef] = useState("");
  const serie = useSerie('comenzi', esteComandaNoua && !searchParams.get('quoteTransfer') && !!contul);
  const [storedSurveyMode,setStoredSurveyMode]=useState({id:'',survey:false});
  const isSurveyOrder=(storedSurveyMode.id===comandaId&&storedSurveyMode.survey)||isSurveyOrderTitle(titlu)||(esteComandaNoua&&!!searchParams.get('survey'));
  const surveyRequirements=surveyOrderRequirements(isSurveyOrder);
  useEffect(()=>{if(esteComandaNoua)return;let disposed=false;surveysRequest<{survey:boolean}>(`/order-mode?order=${comandaId}`).then(r=>{if(!disposed)setStoredSurveyMode({id:comandaId,survey:r.survey});}).catch(()=>{});return()=>{disposed=true;};},[comandaId,esteComandaNoua]);
  useEffect(()=>{if(isSurveyOrder&&activeSection==='estimare')setActiveSection('general');},[isSurveyOrder,activeSection,setActiveSection]); 
  const [descriere, setDescriere] = useState("");
  
  // FILES
  const [, setPathNas] = useState("");
  const [manualPath, setManualPath] = useState("");
  const [pathNasPrint, setPathNasPrint] = useState("");
  const [nasRoot, setNasRoot] = useState("Z:"); // Default fallback

  const [tipLivrare, setTipLivrare] = useState<"livrare" | "curier" | "ridicare" | "montaj" | "">(""); 
  const [detaliiLivrare, setDetaliiLivrare] = useState(""); 
  const [infoMontaj, setInfoMontaj] = useState("");
  const [addressModalType, setAddressModalType] = useState<"livrare" | "montaj" | null>(null); 
  const [tagsUtilaje, setTagsUtilaje] = useState<string[]>([]);
  const [tagsPersoane, setTagsPersoane] = useState<string[]>([]);
  const [simulari, setSimulari] = useState<ReferenceFile[]>([]);
  const [referinteOrdine, setReferinteOrdine] = useState<ReferintaOrderItem[]>([]);
  

  const prevTagsUtilajeRef = useRef<string[]>([]);
  const initialDataRef = useRef<OrderSnapshot>({});
  const initialTagsRef = useRef<string[]>([]);
  const importHandledRef = useRef<string | null>(null);
  const updateImportHandledRef = useRef<string | null>(null);
  const dataStartSetFromImportRef = useRef(false);
  const clientTextareaRef = useRef<HTMLTextAreaElement>(null);
  const titluTextareaRef = useRef<HTMLTextAreaElement>(null);
  const referinteFileInputRef = useRef<HTMLInputElement>(null);
  const [uploadingReferinte, setUploadingReferinte] = useState(false);

  const [statusFlux, setStatusFlux] = useState<Record<string, StatusLed>>({ 'aprobare_grafica': 'nepornit', 'proiectare': 'nepornit', 'dtp': 'nepornit', 'aprovizionare': 'nepornit' });
  const [planificareResurse, setPlanificareResurse] = useState<Record<string, { start?: string; end?: string }>>({});

  const formSnapshot = { titlu, client, clientId, agentId, status, prioritate, dataStart, termenLimitaDate, tipDeadline, transeLivrare, inProductie, esteFerma, ibeeId, ibeeLink, valoareTotala, monedaValoareTotala, liniiOferta, preturi, cerPostcalcul, descriere, manualPath, pathNasPrint, tipLivrare, detaliiLivrare, infoMontaj, tagsUtilaje, tagsPersoane, statusFlux, planificareResurse };
  const save = useManualSave(formSnapshot, `order:${comandaId}`, definitionsLoaded && !loading && !permLoading && accessLevel === 'edit');
  useUnsavedChanges(() => save.hasChanges() || save.isSaving());

  const filteredClients = clientiList.filter(c => c.nume.toLowerCase().includes(client.toLowerCase()));

  // Lista pentru UI: fișiere + separatoare în ordinea referinteOrdine (cu orderIndex pentru mutare)
  const referinteList = React.useMemo((): ReferintaListItem[] => {
    return referinteOrdine
      .map((entry, orderIndex): ReferintaListItem | null => {
        if (typeof entry === 'string') {
          const data = simulari.find(s => s.id === entry);
          if (!data) return null;
          return { type: 'file', orderIndex, id: entry, data };
        }
        return { type: 'separator', orderIndex, id: entry.id, titlu: entry.titlu };
      })
      .filter((x): x is ReferintaListItem => x != null);
  }, [referinteOrdine, simulari]);

  useEffect(() => { setMounted(true); }, []);

  // Centrare verticală header: 1 rând = (H - 1.4em)/2, 2 rânduri = (H - 2.8em)/2. Detectare după scrollHeight (cu h fix scrollHeight = conținut).
  const [headerClientTwoLines, setHeaderClientTwoLines] = useState(false);
  const [headerTitluTwoLines, setHeaderTitluTwoLines] = useState(false);
  useEffect(() => {
    const measure = () => {
      if (clientTextareaRef.current) {
        const el = clientTextareaRef.current;
        const lh = parseFloat(getComputedStyle(el).lineHeight) || 22;
        const sh = el.scrollHeight;
        const ch = el.clientHeight;
        setHeaderClientTwoLines(sh > lh * 1.5 && sh < ch - 2 || sh > ch);
      }
    };
    const t1 = setTimeout(measure, 200);
    const t2 = setTimeout(measure, 450);
    window.addEventListener('resize', measure);
    return () => { clearTimeout(t1); clearTimeout(t2); window.removeEventListener('resize', measure); };
  }, [client, activeSection]);
  useEffect(() => {
    const measure = () => {
      if (titluTextareaRef.current) {
        const el = titluTextareaRef.current;
        const lh = parseFloat(getComputedStyle(el).lineHeight) || 22;
        const sh = el.scrollHeight;
        const ch = el.clientHeight;
        setHeaderTitluTwoLines(sh > lh * 1.5 && sh < ch - 2 || sh > ch);
      }
    };
    const t1 = setTimeout(measure, 200);
    const t2 = setTimeout(measure, 450);
    window.addEventListener('resize', measure);
    return () => { clearTimeout(t1); clearTimeout(t2); window.removeEventListener('resize', measure); };
  }, [titlu, activeSection]);

  // --- HEATMAP ---
  useEffect(() => {
      async function fetchDeliveries() {
          try {
              const records = await pb.collection('comenzi').getFullList<Delivery>({
                  filter: 'termen_limita != "" && status != "livrat" && status != "anulata" && status != "cerere"',
                  fields: 'termen_limita,client,titlu'
              });
              const map: Record<string, Delivery[]> = {};
              records.forEach(rec => {
                  const dateKey = new Date(rec.termen_limita).toISOString().split('T')[0];
                  if(!map[dateKey]) map[dateKey] = [];
                  map[dateKey].push(rec);
              });
              setDeliveryHeatmap(map);
          } catch {}
      }
      fetchDeliveries();
  }, []);

  const getDayClassName = (date: Date) => {
      const offsetDate = new Date(date.getTime() - (date.getTimezoneOffset() * 60000));
      const dateKey = offsetDate.toISOString().split('T')[0];
      const count = (deliveryHeatmap[dateKey] || []).length;
      
      let baseClass = "";
      if (new Date().toDateString() === date.toDateString()) {
          baseClass += "day-today ";
      }

      if (count >= 3) return `${baseClass} day-busy-red`;
      if (count === 2) return `${baseClass} day-busy-yellow`;
      if (count === 1) return `${baseClass} day-busy-green`;
      return `${baseClass} day-free`;
  };

  const renderDayContents = (day: number, date: Date) => {
    const offsetDate = new Date(date.getTime() - (date.getTimezoneOffset() * 60000));
    const dateKey = offsetDate.toISOString().split('T')[0];
    const orders = deliveryHeatmap[dateKey];
    if (orders && orders.length > 0) {
        const tooltipText = orders.map(o => `• ${o.client} - ${o.titlu}`).join('\n');
        return <div title={tooltipText} className="w-full h-full flex items-center justify-center">{day}</div>;
    }
    return <div>{day}</div>;
  };

  // --- HELPERE LOGICA ---
  const selectClient = (c: SheetClient) => { setClient(c.nume); setClientId(c.id); setClientInfoExtra(c.info_extra); setShowClientSuggestions(false); };
  const handleClientChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => { setClient(e.target.value); setClientId(""); setClientInfoExtra(null); setShowClientSuggestions(true); };
  const numeFolderCotatie = `${cleanText(client)} - Cotatie - ${cleanText(titlu)}`;
  const schimbaFlux = (pas: string, nume: string, s: StareFlux) => { setStatusFlux(f => ({ ...f, [pas]: s })); if (!esteComandaNoua) void sendFromRule('flux_led', { titlu, operatiune: `${nume}: ${t(LED_KEYS[s])}` }, { comandaId, link: `/comenzi/${comandaId}` }); };
  const adaugaLinie = () => setLiniiOferta([...liniiOferta, { id: Date.now(), denumire: '', descriere: '', cantitate: 1, um: 'buc' }]);
  const stergeLinie = (id: number) => setLiniiOferta(liniiOferta.filter(l => l.id !== id));
  const updateLinie = (id: number, field: keyof Omit<OfferLine, "id">, value: string | number) => setLiniiOferta(liniiOferta.map(l => l.id === id ? { ...l, [field]: value } : l));
  const applyPreset = (presetId: string) => { if (!presetId) return; const preset = presetsList.find(p => p.id === presetId); if (!preset) return; const newUtilaje = Array.from(new Set([...tagsUtilaje, ...(preset.tags_utilaje || [])])); const newPersoane = Array.from(new Set([...tagsPersoane, ...(preset.tags_persoane || [])])); setTagsUtilaje(newUtilaje); setTagsPersoane(newPersoane); };

  const handleSave = async (forceInProduction?: boolean) => {
      if (saving || save.isSaving()) return;
      if (esteComandaNoua && searchParams.get('quoteTransfer') && !quoteTransfer) { save.failed(null, 'Transferul AI nu a fost încărcat. Revino la cotație și încearcă din nou.'); return; }
      // 1. VALIDARE CAMPURI OBLIGATORII
      const errors = [];
      if (!client.trim()) errors.push("Client"); 
      if (!titlu.trim()) errors.push("Titlu"); 
      if (!agentId) errors.push("Agent"); 
      if (!status) errors.push("Status"); 
      if (!prioritate) errors.push("Prioritate"); 
      if (esteFerma && !termenLimitaDate && tipDeadline !== 'tbd' && tipDeadline !== 'in_transe') errors.push("Deadline (Obligatoriu la Comandă Fermă)"); 
      // if (!descriere.trim()) errors.push("Detalii"); // OPTIONAL ACUM
      if (esteComandaNoua && surveyRequirements.articles && liniiOferta.length === 0) errors.push("Articole"); 
      if (surveyRequirements.logistics && !tipLivrare) errors.push("Logistică");
      if (errors.length > 0) { if (!prioritate || liniiOferta.length === 0) setActiveSection('general'); else if (surveyRequirements.logistics && !tipLivrare) setActiveSection('general'); save.failed(null, "" + t("missing_fields_alert") + " " + errors.join(", ")); return; }

      const nextInProductie = forceInProduction !== undefined ? forceInProduction : inProductie;
      const ticket = save.begin({ ...formSnapshot, inProductie: nextInProductie });
      if (!ticket) return;
      setSaving(true);
      // 2. VERIFICARE DUPLICATE
      try {
          if (ibeeId.trim() && !isIbeeDuplicateCheckSkipped(ibeeId)) {
              const conflict = await findIbeeDuplicate(ibeeId, esteComandaNoua ? undefined : comandaId);
              if (conflict) {
                  save.failed(ticket, `${t("duplicate_ibee_msg")} #${ibeeId}!\n\n${t("client")}: ${conflict.client}\n${t("title")}: ${conflict.titlu}`);
                  setSaving(false); return;
              }
          } else if (!ibeeId.trim()) {
              const duplicateFilter = `status!="cerere" && titlu="${titlu.trim().replace(/\\/g, '\\\\').replace(/"/g, '\\"')}" ${!esteComandaNoua ? `&& id!="${comandaId}"` : quoteTransfer ? `&& id!="${quoteTransfer.id}"` : ''}`;
              const existing = await pb.collection('comenzi').getList(1, 1, { filter: duplicateFilter });
              if (existing.totalItems > 0) {
                  const conflict = existing.items[0];
                  save.failed(ticket, `${t("duplicate_title_msg")} "${titlu}"!\n\n${t("client")}: ${conflict.client}\n\n${t("change_title_or_ibee")}`);
                  setSaving(false); return;
              }
          }
      } catch(err) {
          console.error("Eroare verificare duplicate:", err);
          save.failed(ticket, 'Nu s-au putut verifica duplicatele. Datele au rămas în formular; încearcă din nou.');
          setSaving(false); return;
      }

      let persistedId: string | null = null;
     
      try {
          const newPlan: Record<string, { start?: string; end?: string }> = { ...planificareResurse };
          const livrareCurierDB = tipLivrare === 'curier'; const montajDB = tipLivrare === 'montaj';
          let infoLivrareDB = ""; let infoMontajDB = "";
          if (tipLivrare === 'ridicare') infoLivrareDB = 'RIDICARE'; else if (tipLivrare === 'livrare' || tipLivrare === 'curier') { infoLivrareDB = detaliiLivrare || " "; }
          if (tipLivrare === 'montaj') { infoMontajDB = infoMontaj || " "; }

          let termenLimitaStr = "";
          if (termenLimitaDate) {
              
              const offsetDate = new Date(termenLimitaDate.getTime() - (termenLimitaDate.getTimezoneOffset() * 60000));
              termenLimitaStr = offsetDate.toISOString();
          }

          // PREPARE TRANSE FOR SAVE
          let transeSerialized: DeliveryPart[] | null = null;
          if (tipDeadline === 'in_transe' && transeLivrare.length > 0) {
              try {
                  transeSerialized = transeLivrare.map(t => ({
                      id: t.id || "",
                      data: t.data ? new Date(t.data.getTime() - (t.data.getTimezoneOffset() * 60000)).toISOString() : "",
                      detalii: t.detalii || ""
                  }));
              } catch (err) {
                  console.error("Eroare la serializare tranșe:", err);
                  transeSerialized = [];
              }
          } else {
              transeSerialized = [];
          }

          const orderFields = {
              titlu, client, client_ref: clientId || null, agent_vanzari_ref: agentId || null, 
              status, prioritate, descriere, 
              termen_limita: termenLimitaStr, 
              tip_deadline: tipDeadline, 
              data_start: dataStart ? new Date(dataStart).toISOString() : new Date().toISOString(), 
              in_productie: nextInProductie, 
              elemente_oferta: liniiOferta, livrare_curier: livrareCurierDB, info_livrare: infoLivrareDB, 
              montaj: montajDB, info_montaj: infoMontajDB, tags_utilaje: tagsUtilaje, tags_persoane: tagsPersoane, 
              status_flux: statusFlux, planificare_resurse: newPlan, este_ferma: esteFerma, ibee_id: ibeeId,
              ibee_link: ibeeLink,
              ...(esteComandaNoua && arePreturi ? { valoare_totala: totaluriOferta(liniiOferta.map(l => ({ cantitate: l.cantitate, pret: preturi[l.id] || 0 })), 0).net, moneda_valoare_totala: moneda } : { valoare_totala: parseValoareToNumber(valoareTotala) ?? undefined, ...(monedaValoareTotala ? { moneda_valoare_totala: monedaValoareTotala } : {}) }),
              ...(esteComandaNoua && serie.numar ? { numar: serie.numar } : {}),
          };
          const dataPayload: typeof orderFields & { transe_livrare?: DeliveryPart[] | null; manual_path?: string; path_nas_print?: string } = orderFields;
          
          // Adaugă transe_livrare doar dacă câmpul există (test)
          if (tipDeadline === 'in_transe') {
              dataPayload.transe_livrare = transeSerialized;
          }
          
          // La update includem și path-urile NAS (dacă colecția are câmpurile path_nas_print / manual_path)
          if (!esteComandaNoua) {
              dataPayload.manual_path = manualPath || undefined;
              dataPayload.path_nas_print = pathNasPrint || undefined;
          }

          if (esteComandaNoua) { 
              const record = quoteTransfer ? await saveQuoteOrder(pb, quoteTransfer, dataPayload) : await pb.collection('comenzi').create(dataPayload);
              persistedId = record.id;
              await comercial(`comenzi/${record.id}/articole-din-fisa`, arePreturi ? { moneda, preturi: liniiOferta.map(l => preturi[l.id] || 0) } : {}).catch(() => { if (arePreturi) alert('Comanda a fost creată, dar prețurile pe articol nu s-au salvat. Completează-le din nou în fișă.'); });
              if (cerPostcalcul) await comercial(`comenzi/${record.id}/postcalcul-cere`, { cere: true }).catch(() => alert('Comanda a fost creată, dar cererea de postcalcul nu a fost trimisă. Bifeaz-o din nou în fișă.'));
              const surveyId=searchParams.get('survey');
              if(surveyId){try{await surveysRequest('/link',{project:surveyId,order:record.id,surveyOrder:true});}catch{alert('Comanda a fost creată, dar asocierea releveului nu a reușit. O poți face din pagina Relevee, fără a recrea comanda.');}}
              await sendFromRule('comanda_noua', { titlu, client }, { comandaId: record.id, link: `/comenzi/${record.id}` }); 
              if (quoteTransfer) sessionStorage.removeItem(quoteOrderKey(quoteTransfer.userId, quoteTransfer.id));

          } 
          else { 
              if (workflowMachinesEnabled) {
                const latest = await pb.collection('comenzi').getOne(comandaId), before = (initialDataRef.current.tagsUtilaje || []) as string[];
                dataPayload.tags_utilaje = mergeMachineTagEdits(Array.isArray(latest.tags_utilaje) ? latest.tags_utilaje : [], before, tagsUtilaje);
              }
              const modificari = doarModificarile(incarcatRef.current, dataPayload);
              if (modificari.status_flux) { const acum = await pb.collection('comenzi').getOne(comandaId, { fields: 'id,status_flux', requestKey: null }); modificari.status_flux = { ...acum.status_flux, ...doarModificarile(incarcatRef.current?.status_flux, statusFlux) }; }
              if (Object.keys(modificari).length) incarcatRef.current = await pb.collection('comenzi').update(comandaId, modificari);
              persistedId = comandaId;
              setInProductie(nextInProductie); 
              if (initialDataRef.current.status !== status) {
                  await sendFromRule('comanda_status', { titlu, client, status }, { comandaId, link: `/comenzi/${comandaId}` });
                  await sendStatusNotificationRules(comandaId, status, { titlu, client, status: statusesList.find((s) => s.slug === status)?.nume || status });
                }
              if (initialDataRef.current.prioritate !== prioritate) await sendFromRule('comanda_prioritate', { titlu, client, prioritate }, { comandaId, link: `/comenzi/${comandaId}` });
              if (nextInProductie !== initialDataRef.current.inProductie) { 
                  if(nextInProductie) await sendFromRule('comanda_in_productie', { titlu, client }, { comandaId, link: `/comenzi/${comandaId}` }); 
                  else await sendFromRule('comanda_iesit_productie', { titlu, client }, { comandaId, link: `/comenzi/${comandaId}` }); 
              }
              if (initialDataRef.current.termenLimita !== termenLimitaStr) {
                  const dataVeche = initialDataRef.current.termenLimita ? new Date(initialDataRef.current.termenLimita).toLocaleDateString('ro-RO') : '—';
                  const dataNoua = termenLimitaStr ? new Date(termenLimitaStr).toLocaleDateString('ro-RO') : '—';
                  await sendFromRule('deadline_mutat', { titlu, client, data_veche: dataVeche, data_noua: dataNoua }, { comandaId, link: `/comenzi/${comandaId}` });
              }
              const prevLog = initialDataRef.current.infoLivrare + '|' + initialDataRef.current.infoMontaj + '|' + (initialDataRef.current.montaj ? '1' : '0') + (initialDataRef.current.livrareCurier ? '1' : '0');
              const currLog = (infoLivrareDB || '') + '|' + (infoMontajDB || '') + '|' + (montajDB ? '1' : '0') + (livrareCurierDB ? '1' : '0');
              if (prevLog !== currLog) await sendFromRule('logistica_modificata', { titlu, client }, { comandaId, link: `/comenzi/${comandaId}` });
              if ((initialDataRef.current.descriere || '') !== (descriere || '')) await sendFromRule('detalii_modificate', { titlu, client }, { comandaId, link: `/comenzi/${comandaId}` });
              const prevUtilaje = new Set<string>((initialDataRef.current.tagsUtilaje as string[]) || []);
              const prevPersoane = new Set<string>((initialDataRef.current.tagsPersoane as string[]) || []);
              const currUtilaje = new Set<string>(tagsUtilaje || []);
              const currPersoane = new Set<string>(tagsPersoane || []);
              const addedUtilaje = [...currUtilaje].filter((t: string) => !prevUtilaje.has(t));
              const removedUtilaje = [...prevUtilaje].filter((t: string) => !currUtilaje.has(t));
              const addedPersoane = [...currPersoane].filter((t: string) => !prevPersoane.has(t));
              const removedPersoane = [...prevPersoane].filter((t: string) => !currPersoane.has(t));
              for (const tag of addedUtilaje) { const userIds = await getLinkedUserIdsForTags([tag]); if (userIds.length) await sendSmartNotification('comanda_tag_modificat', { titlu, client, tag, actiune: 'adaugat' }, userIds, `/comenzi/${comandaId}`); }
              for (const tag of removedUtilaje) { const userIds = await getLinkedUserIdsForTags([tag]); if (userIds.length) await sendSmartNotification('comanda_tag_modificat', { titlu, client, tag, actiune: 'scos' }, userIds, `/comenzi/${comandaId}`); }
              for (const tag of addedPersoane) { const userIds = await getLinkedUserIdsForTags([tag]); if (userIds.length) await sendSmartNotification('comanda_tag_modificat', { titlu, client, tag, actiune: 'adaugat' }, userIds, `/comenzi/${comandaId}`); }
              for (const tag of removedPersoane) { const userIds = await getLinkedUserIdsForTags([tag]); if (userIds.length) await sendSmartNotification('comanda_tag_modificat', { titlu, client, tag, actiune: 'scos' }, userIds, `/comenzi/${comandaId}`); }

          }

          if (nextInProductie && newPlan && Object.keys(newPlan).length > 0) {
            const todayStart = new Date(); todayStart.setHours(0,0,0,0);
            const todayEnd = new Date(); todayEnd.setHours(23,59,59,999);
            for (const [machineKey, planData] of Object.entries(newPlan)) {
                const tStart = planData.start ? new Date(planData.start) : (dataStart ? new Date(dataStart) : new Date());
                const tEnd = planData.end ? new Date(planData.end) : (termenLimitaDate ? new Date(termenLimitaDate) : new Date());
                tStart.setHours(0,0,0,0); tEnd.setHours(0,0,0,0);
                if (todayStart <= tEnd && todayEnd >= tStart) {
                    const machineName = machineKey.split('_')[0];
                    const tagObj = allGlobalTags.find((t) => t.nume === machineName || t.nume === machineKey);
                    if (tagObj?.expand?.linked_operators) {
                        const operators = Array.isArray(tagObj.expand.linked_operators) ? tagObj.expand.linked_operators : [tagObj.expand.linked_operators];
                        const opIds = operators.map((op) => op?.id).filter(Boolean);
                        if (opIds.length) await sendSmartNotification('gantt_job_zi_curenta', { titlu, client, utilaj: machineName }, opIds, `/comenzi/${comandaId}`);
                    }
                }
            }
        }
          let syncedMachineTags = tagsUtilaje;
          if (workflowMachinesEnabled && persistedId) {
            try { const synced = await workflowRequest<{ tags: string[]; warning?: string }>({ action: 'syncMachines', target: persistedId, previousTags: initialDataRef.current.tagsUtilaje || [] }); syncedMachineTags = synced.tags; setTagsUtilaje(synced.tags); prevTagsUtilajeRef.current = synced.tags; signalWorkflow(); if (synced.warning) alert(synced.warning); }
            catch (error) { alert('Comanda a fost salvata, dar departamentele nu au putut fi sincronizate cu workflow-ul: ' + (error instanceof Error ? error.message : 'Reincearca salvarea.')); }
          }
          if(isSurveyOrder&&persistedId)void surveysRequest('/order-mode',{order:persistedId}).catch(()=>{});
          initialDataRef.current = { status, prioritate, termenLimita: termenLimitaStr, descriere, liniiCount: liniiOferta.length, inProductie: nextInProductie, tagsUtilaje: syncedMachineTags || [], tagsPersoane: tagsPersoane || [], infoLivrare: infoLivrareDB, infoMontaj: infoMontajDB, montaj: montajDB, livrareCurier: livrareCurierDB };
          initialTagsRef.current = tagsPersoane || [];
          save.saved(ticket, 'Comanda a fost salvată.');
          if (esteComandaNoua && persistedId) router.push(`/comenzi/${persistedId}`);
      } catch (e) {
          console.error("Eroare salvare completă:", e); 
          const details = e && typeof e === 'object' && 'data' in e ? e.data : null;
          const errorMsg = details && typeof details === 'object' && 'data' in details && details.data ? JSON.stringify(details.data) : errorText(e);
          if (persistedId) {
              save.saved(ticket, 'Comanda a fost salvată, dar notificările nu au putut fi trimise complet.');
              if (esteComandaNoua) {
                  if (quoteTransfer) sessionStorage.removeItem(quoteOrderKey(quoteTransfer.userId, quoteTransfer.id));
                  router.push(`/comenzi/${persistedId}`);
              }
          } else save.failed(ticket, 'Comanda nu a fost salvată. Datele au rămas în formular.\n' + errorMsg); 
      } finally { 
         
          setSaving(false); 
      }
  };

  // --- LOGICA IMPORT (noua): o singura rulare per URL (ref evita dublarea la Strict Mode / re-run) ---
  useEffect(() => {
    const importDataRaw = searchParams.get('importIBee');
    if (!importDataRaw) {
      importHandledRef.current = null;
      dataStartSetFromImportRef.current = false;
      return;
    }
    if (!esteComandaNoua || titlu || liniiOferta.length > 0) return;
    if (importHandledRef.current === importDataRaw) return;
    importHandledRef.current = importDataRaw;

    let cancelled = false;
    (async () => {
      try {
        const data = JSON.parse(decodeURIComponent(importDataRaw));
        if (data.ibeeId && data.ibeeId.trim() && !isIbeeDuplicateCheckSkipped(data.ibeeId)) {
          const conflict = await findIbeeDuplicate(data.ibeeId);
          if (conflict && !cancelled) {
            const actualizeaza = confirm(
              `${t("duplicate_ibee_msg")} #${data.ibeeId}.\n\n${t("client")}: ${conflict.client}\n${t("title")}: ${conflict.titlu}\n\n${t("import_update_confirm")}`
            );
            if (cancelled) return;
            if (actualizeaza) {
              importHandledRef.current = null;
              router.push(`/comenzi/${conflict.id}?importIBee=${encodeURIComponent(importDataRaw)}&updateExisting=1`);
              return;
            }
            window.history.replaceState(null, '', '/comenzi/noua');
            importHandledRef.current = null;
            return;
          }
        }
        if (cancelled) return;
        window.history.replaceState(null, '', '/comenzi/noua');
        if (data.client) {
          setClient(data.client);
          let existingClient = clientiList.find((c) => c.nume.toLowerCase() === data.client.toLowerCase());
          if (!existingClient) {
            try {
              const escaped = String(data.client).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
              const { items } = await pb.collection('clienti').getList<SheetClient>(1, 1, { filter: `nume="${escaped}"` });
              existingClient = items[0] || null;
            } catch {}
          }
          if (existingClient) {
            setClientId(existingClient.id);
            setClientInfoExtra(existingClient.info_extra);
          } else {
            const creaza = confirm(t('import_create_client_confirm').replace('{name}', data.client));
            if (creaza) {
              try {
                const rec = await pb.collection('clienti').create<SheetClient>({ nume: data.client, cui: '', adresa: '', email: '', telefon: '', persoana_contact: '', info_extra: {} });
                setClientId(rec.id);
                setClientInfoExtra(rec.info_extra || null);
              } catch (err) {
                alert("Eroare la creare client: " + (errorText(err)));
              }
            }
          }
        }
        if (data.ibeeId) { setIbeeId(data.ibeeId); setEsteFerma(true); }
        if (data.url) { setIbeeLink(data.url); }
        if (data.valoareTotala) setValoareTotala(data.valoareTotala);
        if (data.moneda) setMonedaValoareTotala(String(data.moneda).toUpperCase());
        const isoLivrare = data.dataLivrare ? parseRoDate(data.dataLivrare) : "";
        const isoComanda = data.data ? parseRoDate(data.data) : "";
        if (isoLivrare) setTermenLimitaDate(new Date(isoLivrare));
        let dataStartVal = isoComanda || isoLivrare;
        if (isoComanda && isoLivrare && isoComanda > isoLivrare) dataStartVal = isoLivrare;
        if (dataStartVal) {
          setDataStart(dataStartVal);
          dataStartSetFromImportRef.current = true;
        }
        if (data.note) { setDescriere(data.note); }
        if (data.linii && Array.isArray(data.linii)) {
          const liniiMapate = data.linii.map((l: ImportedLine, idx: number) => ({ id: Date.now() + idx, denumire: l.denumire, descriere: l.descriere || "", cantitate: Number(l.cantitate) || 1, um: l.um || 'buc' }));
          setLiniiOferta(liniiMapate);
        }
      } catch (e) { console.error("Err import:", e); } finally {
        importHandledRef.current = null;
      }
    })();
    return () => { cancelled = true; };
  }, [searchParams, esteComandaNoua, clientiList, titlu, liniiOferta.length, router, t]);

  // --- APLICARE IMPORT PE COMANDA EXISTENTA (updateExisting=1): o singura rulare ---
  useEffect(() => {
    const importDataRaw = searchParams.get('importIBee');
    const updateExisting = searchParams.get('updateExisting') === '1';
    if (!importDataRaw || !updateExisting) {
      updateImportHandledRef.current = null;
      return;
    }
    if (esteComandaNoua || loading) return;
    if (updateImportHandledRef.current === importDataRaw) return;
    updateImportHandledRef.current = importDataRaw;

    (async () => {
      try {
        window.history.replaceState(null, '', window.location.pathname);
        const data = JSON.parse(decodeURIComponent(importDataRaw));
        if (data.client) {
          setClient(data.client);
          let existingClient = clientiList.find((c) => c.nume.toLowerCase() === data.client.toLowerCase());
          if (!existingClient) {
            try {
              const escaped = String(data.client).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
              const { items } = await pb.collection('clienti').getList<SheetClient>(1, 1, { filter: `nume="${escaped}"` });
              existingClient = items[0] || null;
            } catch {}
          }
          if (existingClient) {
            setClientId(existingClient.id);
            setClientInfoExtra(existingClient.info_extra);
          } else {
            const creaza = confirm(t('import_create_client_confirm').replace('{name}', data.client));
            if (creaza) {
              try {
                const rec = await pb.collection('clienti').create<SheetClient>({ nume: data.client, cui: '', adresa: '', email: '', telefon: '', persoana_contact: '', info_extra: {} });
                setClientId(rec.id);
                setClientInfoExtra(rec.info_extra || null);
              } catch (err) {
                alert("Eroare la creare client: " + (errorText(err)));
              }
            }
          }
        }
        if (data.ibeeId) { setIbeeId(data.ibeeId); setEsteFerma(true); }
        if (data.url) { setIbeeLink(data.url); }
        if (data.valoareTotala) setValoareTotala(data.valoareTotala);
        if (data.moneda) setMonedaValoareTotala(String(data.moneda).toUpperCase());
        const isoLivrare = data.dataLivrare ? parseRoDate(data.dataLivrare) : "";
        const isoComanda = data.data ? parseRoDate(data.data) : "";
        if (isoLivrare) setTermenLimitaDate(new Date(isoLivrare));
        let dataStartVal = isoComanda || isoLivrare;
        if (isoComanda && isoLivrare && isoComanda > isoLivrare) dataStartVal = isoLivrare;
        if (dataStartVal) {
          setDataStart(dataStartVal);
          dataStartSetFromImportRef.current = true;
        }
        if (data.note) { setDescriere(data.note); }
        if (data.linii && Array.isArray(data.linii)) {
          const liniiMapate = data.linii.map((l: ImportedLine, idx: number) => ({ id: Date.now() + idx, denumire: l.denumire, descriere: l.descriere || "", cantitate: Number(l.cantitate) || 1, um: l.um || 'buc' }));
          setLiniiOferta(liniiMapate);
        }
      } catch (e) { console.error("Err import update:", e); } finally {
        updateImportHandledRef.current = null;
      }
    })();
  }, [searchParams, esteComandaNoua, loading, clientiList, t]);

  // --- REFERINȚE VIZUALE: upload + reordonare ---
  const uploadSimulariMultiple = async (files: File[]) => {
    if (esteComandaNoua || accessLevel === 'view') return;
    const accepted = Array.from(files).filter(isReferintaVizualeFile);
    if (!accepted.length) return;
    setUploadingReferinte(true);
    try {
      const created: ReferenceFile[] = [];
      for (const file of accepted) {
        const formData = new FormData();
        formData.append('comanda', comandaId);
        appendReferintaUploadFields(formData, file);
        const rec = await pb.collection('comenzi_simulari').create<ReferenceFile>(formData);
        created.push(rec);
      }
      setSimulari((prev) => [...prev, ...created]);
      setReferinteOrdine((prev) => {
        const next = [...prev, ...created.map((r) => r.id)];
        saveReferinteOrdine(next);
        return next;
      });
      if (created.some((record) => !record.nume_original)) {
        alert('Fișierele au fost încărcate, dar PocketBase nu a păstrat numele originale. În colecția comenzi_simulari adaugă câmpul Text opțional „nume_original”, apoi reîncarcă fișierele pentru a păstra denumirile exacte.');
      }
    } catch (e) {
      alert('Eroare upload: ' + errorText(e));
    } finally {
      setUploadingReferinte(false);
    }
  };

  const uploadSimulare = async (file: File) => uploadSimulariMultiple([file]);

  const pasteReferences = React.useEffectEvent((files: File[]) => uploadSimulariMultiple(files));
  useEffect(() => {
    const handlePaste = async (e: ClipboardEvent) => {
      if (!e.clipboardData || esteComandaNoua || accessLevel === 'view') return;
      const files: File[] = [];
      for (let i = 0; i < e.clipboardData.items.length; i++) {
        const blob = e.clipboardData.items[i].getAsFile();
        if (blob && isReferintaVizualeFile(blob)) files.push(blob);
      }
      if (files.length) await pasteReferences(files);
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [comandaId, esteComandaNoua, accessLevel]);

  const handleDrag = (e: React.DragEvent) => {
    if (accessLevel === 'view') return;
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') setDragActive(true);
    else if (e.type === 'dragleave') setDragActive(false);
  };
  const handleDragDetalii = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); if (e.type === "dragenter" || e.type === "dragover") setDragActiveDetalii(true); else if (e.type === "dragleave") setDragActiveDetalii(false); };
  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    setDragActiveDetalii(false);
    if (accessLevel === 'view' || esteComandaNoua) return;
    if (e.dataTransfer.files?.length) {
      await uploadSimulariMultiple(Array.from(e.dataTransfer.files));
    }
  };

  const handleReferinteFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files;
    if (selected?.length) await uploadSimulariMultiple(Array.from(selected));
    e.target.value = '';
  };

  const referinteSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleReferinteDragEnd = (event: DragEndEvent) => {
    if (accessLevel === 'view') return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const findIdx = (id: string) =>
      referinteOrdine.findIndex((entry) => (typeof entry === 'string' ? entry === id : entry.id === id));
    const oldIndex = findIdx(String(active.id));
    const newIndex = findIdx(String(over.id));
    if (oldIndex === -1 || newIndex === -1) return;
    const arr = arrayMove(referinteOrdine, oldIndex, newIndex);
    setReferinteOrdine(arr);
    saveReferinteOrdine(arr);
  };

  const openReferintaViewer = (fileId: string) => {
    const idx = simulari.findIndex((s) => s.id === fileId);
    setViewerIndex(idx >= 0 ? idx : 0);
    setViewerOpen(true);
  };
  const saveReferinteOrdine = (ord: ReferintaOrderItem[]) => {
    pb.collection('comenzi').update(comandaId, { referinte_ordine: ord }).catch(() => {});
  };
  const stergeSimulare = async (id: string) => {
    if(!confirm(t('delete_title') + "?")) return;
    try {
      await pb.collection('comenzi_simulari').delete(id);
      setSimulari(prev => prev.filter(s => s.id !== id));
      setReferinteOrdine(prev => {
        const next = prev.filter((x) => x !== id);
        saveReferinteOrdine(next);
        return next;
      });
    } catch {}
  };

  const adaugaSeparator = () => {
    const id = 'sep_' + (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36));
    const nou: ReferintaOrderItem = { type: 'separator', id, titlu: 'Nou separator' };
    setReferinteOrdine(prev => {
      const next = [nou, ...prev];
      saveReferinteOrdine(next);
      return next;
    });
  };
  const actualizeazaSeparator = (separatorId: string, titlu: string) => {
    setReferinteOrdine(prev => {
      const next = prev.map((e): ReferintaOrderItem =>
        (typeof e === 'object' && e.type === 'separator' && e.id === separatorId) ? { ...e, titlu } : e
      );
      saveReferinteOrdine(next);
      return next;
    });
  };
  const stergeSeparator = (separatorId: string) => {
    setReferinteOrdine(prev => {
      const next = prev.filter((e) => !(typeof e === 'object' && e.type === 'separator' && e.id === separatorId));
      saveReferinteOrdine(next);
      return next;
    });
  };

  const stergeToateReferintele = async () => {
    if (!confirm('Ștergi toate fișierele din referințe vizuale? Separatoarele rămân.')) return;
    try {
      const list = await pb.collection('comenzi_simulari').getFullList<ReferenceFile>({ filter: `comanda="${comandaId}"` });
      for (const rec of list) await pb.collection('comenzi_simulari').delete(rec.id).catch(() => {});
      setSimulari([]);
      setReferinteOrdine(prev => {
        const next = prev.filter((e): e is { type: 'separator'; id: string; titlu: string } => typeof e === 'object' && e.type === 'separator');
        saveReferinteOrdine(next);
        return next;
      });
    } catch (e) { alert('Eroare: ' + errorText(e)); }
  };

  // --- PDF ---
  const genereazaFisaComanda = async () => {
    setGeneratingPdf(true);
    try {
        const doc = new jsPDF();
        doc.setFont("helvetica");
        const pageWidth = doc.internal.pageSize.getWidth();
        const pageHeight = doc.internal.pageSize.getHeight();
        const margin = 14;
        const contentWidth = pageWidth - (margin * 2);
        
        let logoHeight = 0;
        try {
            const settings = await pb.collection('app_settings').getList(1, 1);
            if (settings.items.length > 0 && settings.items[0].logo) {
                const item = settings.items[0];
                const logoUrl = typeof pb.files.getURL === 'function' ? pb.files.getURL(item, item.logo) : pb.files.getUrl(item, item.logo);
                if (logoUrl) {
                    const res = await fetchResourceForPdf(logoUrl, 'image');
                    if (res && res[0] && !res[0].isPdf) {
                        const img = new Image(); img.src = res[0].data;
                        await new Promise(r => img.onload = r);
                        const ratio = img.width / img.height;
                        let printW = 40; let printH = printW / ratio;
                        if(printH > 20) { printH = 20; printW = printH * ratio; }
                        doc.addImage(res[0].data, res[0].format, margin, 10, printW, printH); 
                        logoHeight = printH;
                    }
                }
            }
        } catch {}

        try { const qrDataUrl = await QRCode.toDataURL(window.location.href); doc.addImage(qrDataUrl, 'PNG', pageWidth - margin - 20, 10, 20, 20); } catch {}

        doc.setFontSize(22); doc.setFont("helvetica", "bold");
        doc.text(ibeeId ? `#${ibeeId}` : "Cotatie", pageWidth / 2, 20, { align: 'center' });
        doc.setFontSize(10); doc.setFont("helvetica", "normal"); doc.setTextColor(100);
        doc.text("Fisa de Productie", pageWidth / 2, 26, { align: 'center' });
        doc.setTextColor(0);

        let cursorY = Math.max(35, logoHeight + 20);

        const col1X = margin + 5; const col2X = margin + (contentWidth / 2) + 5; const rowH = 6; const colW = (contentWidth / 2) - 35;
        const clientLines = doc.splitTextToSize(cleanText(client || "-"), colW);
        const titluLines = doc.splitTextToSize(cleanText(titlu || "-"), colW);
        const agentName = agentiList.find(a => a.id === agentId)?.nume || "-"; const agentLines = doc.splitTextToSize(cleanText(agentName), colW);
        const stName = statusesList.find(s => s.slug === status)?.nume || status; const stLines = doc.splitTextToSize(cleanText(stName || "-"), colW);
        const prName = prioritiesList.find(p => p.slug === prioritate)?.nume || prioritate; const prLines = doc.splitTextToSize(cleanText(prName || "-"), colW);
        const deadlineStr = tipDeadline === 'tbd' ? "TBD" : (termenLimitaDate ? termenLimitaDate.toLocaleDateString('ro-RO') : "Nespecificat") + (tipDeadline === 'in_transe' ? " (TRANSE)" : tipDeadline ? ` (${tipDeadline.toUpperCase()})` : "");
        const dlLines = doc.splitTextToSize(cleanText(deadlineStr), colW);
        const boxHeight = 8 + Math.max(
            clientLines.length * rowH + titluLines.length * rowH + agentLines.length * rowH,
            stLines.length * rowH + prLines.length * rowH + dlLines.length * rowH
        ) + 6;
        doc.setDrawColor(200); doc.setFillColor(252, 252, 252); doc.roundedRect(margin, cursorY, contentWidth, boxHeight, 2, 2, 'FD');
        doc.setFontSize(9);
        let yL = cursorY + 8; doc.setFont("helvetica", "bold"); doc.text("Client:", col1X, yL); doc.setFont("helvetica", "normal"); doc.text(clientLines, col1X + 25, yL); yL += clientLines.length * rowH;
        doc.setFont("helvetica", "bold"); doc.text("Lucrare:", col1X, yL); doc.setFont("helvetica", "normal"); doc.text(titluLines, col1X + 25, yL); yL += titluLines.length * rowH;
        doc.setFont("helvetica", "bold"); doc.text("Agent:", col1X, yL); doc.setFont("helvetica", "normal"); doc.text(agentLines, col1X + 25, yL);
        let yR = cursorY + 8; doc.setFont("helvetica", "bold"); doc.text("Status:", col2X, yR); doc.setFont("helvetica", "normal"); doc.text(stLines, col2X + 25, yR); yR += stLines.length * rowH;
        doc.setFont("helvetica", "bold"); doc.text("Prioritate:", col2X, yR); doc.setFont("helvetica", "normal"); doc.text(prLines, col2X + 25, yR); yR += prLines.length * rowH;
        doc.setFont("helvetica", "bold"); doc.text("Deadline:", col2X, yR); doc.setFont("helvetica", "normal"); doc.text(dlLines, col2X + 25, yR);
        cursorY += boxHeight + 8;
        
        // TRANSE LIVRARE BOX
        if(tipDeadline === 'in_transe' && transeLivrare.length > 0) {
            const transeWithData = transeLivrare.filter(t => t.data);
            if(transeWithData.length > 0) {
                doc.setDrawColor(200); doc.setFillColor(255, 250, 240);
                const transeLines = transeWithData.map((t, i) => {
                    const dateStr = t.data ? new Date(t.data).toLocaleDateString('ro-RO') : '-';
                    const details = t.detalii ? ` - ${cleanText(t.detalii)}` : '';
                    return `Transa ${i+1}: ${dateStr}${details}`;
                });
                const transeBoxH = 12 + (transeLines.length * 5);
                doc.roundedRect(margin, cursorY, contentWidth, transeBoxH, 2, 2, 'FD');
                doc.setFontSize(9); doc.setFont("helvetica", "bold"); doc.setTextColor(100);
                doc.text("Transe Livrare:", margin + 5, cursorY + 6);
                doc.setFont("helvetica", "normal"); doc.setTextColor(0); doc.setFontSize(8);
                transeLines.forEach((line, idx) => {
                    doc.text(line, margin + 5, cursorY + 11 + (idx * 5));
                });
                cursorY += transeBoxH + 5;
            }
        }

        let logisticaText = ""; if(tipLivrare === 'livrare' || tipLivrare === 'curier') logisticaText = `LIVRARE: ${detaliiLivrare}`; else if(tipLivrare === 'ridicare') logisticaText = "RIDICARE SEDIU"; else if(tipLivrare === 'montaj') logisticaText = `MONTAJ: ${infoMontaj}`; logisticaText = cleanText(logisticaText);
        if (!!logisticaText) { doc.setDrawColor(200); doc.setFillColor(255, 255, 255); const logLines = doc.splitTextToSize(logisticaText, contentWidth - 30); const logBoxH = 15 + (logLines.length * 4); doc.roundedRect(margin, cursorY, contentWidth, logBoxH, 2, 2, 'S'); doc.setFontSize(10); doc.setFont("helvetica", "bold"); doc.setTextColor(50); doc.text("Logistica", margin + 5, cursorY + 6); doc.setFontSize(9); doc.setFont("helvetica", "normal"); doc.setTextColor(0); doc.text(logLines, margin + 5, cursorY + 12); cursorY += logBoxH + 5; }

        // --- ADAUGARE PATH NAS ---
        let pathToPrint = manualPath;
        if (!pathToPrint) {
            pathToPrint = `${nasRoot}\\${cleanText(client)}\\${ibeeId ? ibeeId + ' - ' : ''}${cleanText(titlu)}`;
        }
        if (pathToPrint) {
            const pathY = cursorY; 
            doc.setFontSize(8); doc.setTextColor(80); doc.setFont("helvetica", "normal");
            doc.text(`NAS: ${pathToPrint}`, margin, pathY + 3);
            cursorY += 8;
        }
        // -------------------------

        if (tagsUtilaje.length > 0 || tagsPersoane.length > 0) {
             const resBoxY = cursorY; doc.setDrawColor(200); let resCursorX = margin + 5; let resCursorY = resBoxY + 14; 
             const drawPill = (text: string, type: 'machine' | 'person') => { const txt = cleanText(text); const w = doc.getTextWidth(txt) + 6; if (resCursorX + w > pageWidth - margin - 5) { resCursorX = margin + 5; resCursorY += 8; } doc.setFillColor(type === 'machine' ? 59 : 16, type === 'machine' ? 130 : 185, type === 'machine' ? 246 : 129); doc.roundedRect(resCursorX, resCursorY - 5, w, 6, 1, 1, 'F'); doc.setTextColor(255, 255, 255); doc.setFontSize(8); doc.setFont("helvetica", "bold"); doc.text(txt, resCursorX + 3, resCursorY - 1); resCursorX += w + 2; };
             doc.setTextColor(50); doc.setFontSize(10); doc.setFont("helvetica", "bold"); doc.text("Resurse:", margin + 5, resBoxY + 6); tagsUtilaje.forEach(t => drawPill(t, 'machine')); tagsPersoane.forEach(t => drawPill(t, 'person'));
             const boxH = (resCursorY + 5) - resBoxY; doc.setDrawColor(200); doc.rect(margin, resBoxY, contentWidth, boxH, 'S'); cursorY += boxH + 8;
        }

        doc.setTextColor(0); const finalBody: RowInput[] = []; liniiOferta.forEach((l, i) => { finalBody.push([i+1, cleanText(l.denumire), l.cantitate + ' ' + l.um]); if(l.descriere) { finalBody.push(['', { content: cleanText(l.descriere), styles: { fontStyle: 'italic', textColor: 100, fontSize: 8 } }, '']); } });
        autoTable(doc, { startY: cursorY, head: [['#', 'Articol', 'Cant']], body: finalBody, theme: 'grid', headStyles: { fillColor: [50, 50, 50] }, columnStyles: { 0: { cellWidth: 10 }, 2: { cellWidth: 25, halign: 'center' } }, margin: { left: margin, right: margin } });
        cursorY = (doc as typeof doc & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;

        if(descriere) { doc.setDrawColor(200); doc.setFontSize(11); doc.setFont("helvetica", "bold"); doc.text("Instructiuni:", margin, cursorY); cursorY += 6; doc.setFontSize(10); doc.setFont("helvetica", "normal"); const textLines = doc.splitTextToSize(cleanText(descriere), contentWidth - 10); const instrH = (textLines.length * 5) + 10; if (cursorY + instrH > pageHeight - 20) { doc.addPage(); cursorY = 20; } doc.roundedRect(margin, cursorY - 5, contentWidth, instrH, 2, 2, 'S'); doc.text(textLines, margin + 5, cursorY); cursorY += instrH + 5; }

        // Lista ordonată pentru PDF: fișiere (din referinteOrdine) + separatoare
        type PdfItem = { type: 'file'; data: ReferenceFile } | { type: 'separator'; titlu: string };
        const pdfItems: PdfItem[] = [];
        for (const entry of referinteOrdine) {
            if (typeof entry === 'string') {
                const sim = simulari.find((s) => s.id === entry);
                if (sim) pdfItems.push({ type: 'file', data: sim });
            } else {
                pdfItems.push({ type: 'separator', titlu: entry.titlu || 'Separator' });
            }
        }

        if (pdfItems.length > 0) {
            if (cursorY + 50 > pageHeight) { doc.addPage(); cursorY = 20; } doc.setFontSize(12); doc.setFont("helvetica", "bold"); doc.setTextColor(0); doc.text("Referinte Vizuale (Sumar):", margin, cursorY); cursorY += 8;
            const gridSize = 30; const gap = 5; const labelH = 12; let startX = margin;
            for (let i = 0; i < pdfItems.length; i++) {
                const item = pdfItems[i];
                if (startX + gridSize > pageWidth - margin) { startX = margin; cursorY += gridSize + gap + labelH; } if (cursorY + gridSize + labelH > pageHeight - 20) { doc.addPage(); cursorY = 20; }
                if (item.type === 'separator') {
                    doc.setDrawColor(220); doc.setFillColor(255, 248, 220); doc.rect(startX, cursorY, gridSize, gridSize, 'FD'); doc.setFontSize(7); doc.setTextColor(140, 80, 0); const sepLines = doc.splitTextToSize(cleanText(item.titlu) || "—", gridSize - 4).slice(0, 2); doc.text(sepLines, startX + 2, cursorY + 14); doc.setTextColor(0);
                } else {
                    const isPdf = item.data.imagine.toLowerCase().endsWith('.pdf'); const url = pb.files.getUrl(item.data, item.data.imagine);
                    if (isPdf) { doc.setDrawColor(200); doc.setFillColor(245, 245, 245); doc.rect(startX, cursorY, gridSize, gridSize, 'FD'); doc.setFontSize(8); doc.setTextColor(100); doc.text("PDF DOC", startX + 5, cursorY + 15); doc.setTextColor(0); }
                    else { const res = await fetchResourceForPdf(url, 'image'); if (res && res[0] && !res[0].isPdf) { try { doc.addImage(res[0].data, res[0].format, startX, cursorY, gridSize, gridSize, undefined, 'FAST'); } catch {} } }
                    doc.setFontSize(7); doc.setFont("helvetica", "normal"); doc.setTextColor(0);
                    const nameLines = doc.splitTextToSize(cleanText(getReferintaDisplayName(item.data.id, item.data.imagine, item.data.nume_original)), gridSize - 4).slice(0, 2);
                    doc.text(nameLines, startX, cursorY + gridSize + 3);
                }
                startX += gridSize + gap;
            }
        }

        const pdfBytes = doc.output('arraybuffer'); const mergedPdf = await PDFDocument.load(pdfBytes); const font = await mergedPdf.embedFont(StandardFonts.Helvetica);
        const pdfMargin = 20;

        // Adăugare pagini în ordinea referinteOrdine: separatoare = pagină albă cu titlu; fișiere PDF = copiere pagini; imagini = 2 pe pagină (păstrând ordinea)
        const imageBuffer: { data: string; format: string; name: string }[] = [];
        const flushImagePage = async () => {
            if (imageBuffer.length === 0) return;
            const page = mergedPdf.addPage([595, 842]); const { width, height } = page.getSize(); const halfHeight = (height - (pdfMargin * 2)) / 2;
            const img1 = imageBuffer[0]; let emb1; if (img1.format === 'PNG') emb1 = await mergedPdf.embedPng(img1.data); else emb1 = await mergedPdf.embedJpg(img1.data);
            const dims1 = emb1.scaleToFit(width - (pdfMargin * 2), halfHeight - 20);
            page.drawImage(emb1, { x: (width - dims1.width) / 2, y: height - pdfMargin - dims1.height, width: dims1.width, height: dims1.height });
            page.drawText(`Ref: ${img1.name}`, { x: pdfMargin, y: height - pdfMargin - dims1.height - 12, size: 9, font });
            if (imageBuffer.length > 1) {
                const img2 = imageBuffer[1]; let emb2; if (img2.format === 'PNG') emb2 = await mergedPdf.embedPng(img2.data); else emb2 = await mergedPdf.embedJpg(img2.data);
                const dims2 = emb2.scaleToFit(width - (pdfMargin * 2), halfHeight - 20);
                page.drawImage(emb2, { x: (width - dims2.width) / 2, y: pdfMargin + 20, width: dims2.width, height: dims2.height });
                page.drawText(`Ref: ${img2.name}`, { x: pdfMargin, y: pdfMargin + 10, size: 9, font });
            }
        };

        for (let i = 0; i < pdfItems.length; i++) {
            const item = pdfItems[i]; const next = pdfItems[i + 1];
            if (item.type === 'separator') {
                const page = mergedPdf.addPage([595, 842]); const { width, height } = page.getSize();
                const titlu = item.titlu || ' ';
                const textSize = 24; const textW = font.widthOfTextAtSize(titlu, textSize); const textX = (width - textW) / 2; const textY = height / 2 - textSize / 2;
                page.drawText(titlu, { x: textX, y: textY, size: textSize, font, color: rgb(0.2, 0.2, 0.2) });
            } else if (item.data.imagine.toLowerCase().endsWith('.pdf')) {
                const url = pb.files.getUrl(item.data, item.data.imagine);
                const res = await fetchResourceForPdf(url, 'pdf'); if (res && res[0] && res[0].isPdf) {
                    try { const srcPdf = await PDFDocument.load(res[0].data); const copiedPages = await mergedPdf.copyPages(srcPdf, srcPdf.getPageIndices()); copiedPages.forEach((p) => mergedPdf.addPage(p)); } catch {}
                }
            } else {
                const url = pb.files.getUrl(item.data, item.data.imagine);
                const res = await fetchResourceForPdf(url, 'image'); if (res && res[0] && !res[0].isPdf) imageBuffer.push({ ...res[0], name: getReferintaDisplayName(item.data.id, item.data.imagine, item.data.nume_original) });
                const nextIsImage = next?.type === 'file' && !next.data.imagine.toLowerCase().endsWith('.pdf');
                if (imageBuffer.length === 2 || (imageBuffer.length === 1 && !nextIsImage)) { await flushImagePage(); imageBuffer.length = 0; }
            }
        }
        if (imageBuffer.length > 0) { await flushImagePage(); }

        const totalPages = mergedPdf.getPageCount(); const pages = mergedPdf.getPages();
        for (let i = 0; i < totalPages; i++) {
            const p = pages[i]; const { width } = p.getSize();
            const text = `Pagina ${i + 1} din ${totalPages}`;
            p.drawText(text, { x: width - 80, y: 14, size: 8, font, color: rgb(0.5, 0.5, 0.5) });
        }

        const finalPdfBytes = await mergedPdf.save();
        const blob = new Blob([new Uint8Array(finalPdfBytes)], { type: 'application/pdf' });
        const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = `Fisa_${cleanText(client)}_${ibeeId}.pdf`; link.click();

    } catch (e) { alert("Eroare PDF: " + errorText(e)); } finally { setGeneratingPdf(false); }
  };

  useEffect(() => {
    async function loadDefs() {
        try {
            const [sList, pList, aList, cList, presetData, tList] = await Promise.all([
                pb.collection('workflow_statuses').getFullList<OrderOption>({ sort: 'ordine' }),
                pb.collection('workflow_priorities').getFullList<OrderOption>({ sort: 'ordine' }),
                pb.collection('agenti_vanzari').getFullList<SheetAgent>({ sort: 'nume', filter: 'activ=true', expand: 'tag_id' }),
                pb.collection('clienti').getFullList<SheetClient>({ sort: 'nume' }),
                pb.collection('configuratii_productie').getFullList<ProductionPreset>({ sort: 'nume' }).catch(() => []),
                pb.collection('global_tags').getFullList<SheetTag>({ expand: 'linked_operators' })
            ]);
            setStatusesList(sList); setPrioritiesList(pList); setAgentiList(aList); setClientiList(cList); setPresetsList(presetData);
            setAllGlobalTags(tList);
            let comenziDefaults = parseComenziDefaults(null);
            try { const settings = await pb.collection('app_settings').getFirstListItem(''); 

                if(settings.nas_path) setNasRoot(settings.nas_path);
                comenziDefaults = parseComenziDefaults(settings.comenzi_defaults);
            } catch {}
            if (esteComandaNoua) {
                if (!dataStartSetFromImportRef.current) setDataStart(new Date().toISOString().split('T')[0]);
                const persoaneInit: string[] = collectDefaultPersoaneTags(
                  comenziDefaults,
                  tList as unknown as { nume?: string; user_associated?: string; tip?: string }[]
                );
                const currentUser = pb.authStore.model;
                if(currentUser) {
                    const agentGasit = aList.find((a) => a.user_account === currentUser.id);
                    if (agentGasit) setAgentId(agentGasit.id);
                    try { const myTag = await pb.collection('global_tags').getFirstListItem(`user_associated="${currentUser.id}"`); if(myTag?.nume) persoaneInit.push(myTag.nume); } catch {}
                }
                if (persoaneInit.length) setTagsPersoane(Array.from(new Set(persoaneInit)));
                if (comenziDefaults.status) setStatus(comenziDefaults.status);
                if (comenziDefaults.prioritate) setPrioritate(comenziDefaults.prioritate);
                if (comenziDefaults.tip_deadline) setTipDeadline(comenziDefaults.tip_deadline);
                if (comenziDefaults.tip_livrare) setTipLivrare(comenziDefaults.tip_livrare);
                if (comenziDefaults.in_productie) setInProductie(true);
                if (comenziDefaults.este_ferma) setEsteFerma(true);
                if (comenziDefaults.tags_utilaje?.length) setTagsUtilaje(Array.from(new Set(comenziDefaults.tags_utilaje)));
            }
        } catch (e) { console.error("Err definitions:", e); }
        finally { setDefinitionsLoaded(true); }
    }
    loadDefs();
  }, [esteComandaNoua]);

  useEffect(() => {
    const transferId = searchParams.get('quoteTransfer');
    if (!esteComandaNoua || !definitionsLoaded || !transferId || quoteTransferHandled.current === transferId) return;
    quoteTransferHandled.current = transferId;
    try {
      const currentUser = pb.authStore.record;
      if (!currentUser?.id) throw new Error('Autentifică-te din nou înainte de transfer.');
      const transfer = readQuoteOrder(sessionStorage, currentUser.id, transferId);
      const selectedClient = clientiList.find(c => c.id === transfer.draft.clientRef);
      if (!selectedClient) throw new Error('Clientul selectat nu mai este accesibil. Revino în cotație și selectează din nou clientul.');
      const values = quoteOrderDefaults(transfer, statusesList, prioritiesList, agentiList);
      setQuoteTransfer(transfer); setClient(selectedClient.nume); setClientId(selectedClient.id); setTitlu(values.title);
      setAgentId(values.agentId); setStatus(values.status); setPrioritate(values.priority); setDescriere(values.details);
      setLiniiOferta(values.lines); setTermenLimitaDate(values.deadline); setTipDeadline('fix'); setTipLivrare('livrare'); setInProductie(false); setEsteFerma(false);
      setQuoteTransferNotice(['Estimarea AI a fost preluată. La salvare se transferă și consumurile, inclusiv cele fără prețuri.', !values.agentId ? 'Nu există un agent activ asociat în mod unic contului tău. Alege manual agentul.' : '', !values.status ? 'Statusul „Necesar prețuri” nu a fost găsit în configurare. Verifică statusurile din Administrare.' : '', !values.priority ? 'Prioritatea standard nu a fost identificată. Alege prioritatea.' : ''].filter(Boolean).join(' '));
    } catch (error) { setQuoteTransferNotice(error instanceof Error ? error.message : 'Transferul AI nu a putut fi încărcat.'); }
  }, [esteComandaNoua, definitionsLoaded, searchParams, clientiList, statusesList, prioritiesList, agentiList]);

  useEffect(()=>{
    const id=searchParams.get('survey');if(!esteComandaNoua||!definitionsLoaded||!id||surveyTransferHandled.current===id)return;surveyTransferHandled.current=id;
    surveysRequest<{survey:{title:string;client:string}}>(`/items?project=${id}&page=1`).then(({survey})=>{setTitlu(`[Releveu] ${survey.title}`.slice(0,250));setClient(survey.client);setClientId('');setDescriere(`Releveu la locație: ${survey.title}. Schițele, fotografiile și cotele sunt disponibile în modulul Relevee.`);}).catch(()=>setQuoteTransferNotice('Releveul nu a putut fi preluat. Verifică accesul și asociază-l ulterior din modulul Relevee.'));
  },[esteComandaNoua,definitionsLoaded,searchParams]);

  // Încarcă referințe vizuale + ordinea (inclusiv separatoare)
  useEffect(() => {
    if(esteComandaNoua) return;
    (async () => {
      try {
        const [orderRec, sims] = await Promise.all([
          pb.collection('comenzi').getOne(comandaId, { fields: 'referinte_ordine' }).catch(() => ({ referinte_ordine: null })),
          pb.collection('comenzi_simulari').getFullList<ReferenceFile>({ filter: `comanda="${comandaId}"`, sort: '-created' })
        ]);
        setSimulari(sims);
        const raw = orderRec?.referinte_ordine;
        const order: ReferintaOrderItem[] = Array.isArray(raw) ? raw.filter((e) =>
          typeof e === 'string' || (e && typeof e === 'object' && e.type === 'separator' && e.id != null)
        ) : [];
        if (order.length > 0) {
          setReferinteOrdine(order);
        } else {
          setReferinteOrdine(sims.map((s) => s.id));
        }
      } catch {
        setSimulari([]);
        setReferinteOrdine([]);
      }
    })();
  }, [comandaId, esteComandaNoua, router]);

  useEffect(() => {
      if (!agentId || !agentiList.length) return;
      const agentData = agentiList.find(a => a.id === agentId);
      if (agentData && agentData.expand && agentData.expand.tag_id) {
          const tagName = agentData.expand.tag_id.nume;
          setTagsPersoane(prev => { if (!prev.includes(tagName)) return [...prev, tagName]; return prev; });
      }
  }, [agentId, agentiList]);

  useEffect(() => {
      if (allGlobalTags.length === 0) return;
      const addedMachines = tagsUtilaje.filter(m => !prevTagsUtilajeRef.current.includes(m));
      if (addedMachines.length > 0) {
          const newOperators = new Set(tagsPersoane);
          let changesMade = false;
          addedMachines.forEach(machineName => {
              const tagObj = allGlobalTags.find(t => t.nume === machineName);
              if (tagObj && tagObj.expand && tagObj.expand.linked_operators) {
                  const operators = Array.isArray(tagObj.expand.linked_operators) ? tagObj.expand.linked_operators : [tagObj.expand.linked_operators];
                  operators.forEach((op) => { if (op && op.nume) { newOperators.add(op.nume); changesMade = true; } });
              }
          });
          if (changesMade) { setTagsPersoane(Array.from(newOperators)); }
      }
      prevTagsUtilajeRef.current = tagsUtilaje;
  }, [tagsUtilaje, allGlobalTags, tagsPersoane]);

  useEffect(() => {
    if (esteComandaNoua) return;
    async function loadData() {
     
      try {
        const record = await pb.collection('comenzi').getOne(comandaId);
        setNumarComanda(record.numar || ''); setCerereRef(record.cerere_ref || '');
        if (esteCerere(record as { status?: string })) { router.replace(adresaComanda(record as { id: string })); return; }
        incarcatRef.current = record;
        setTitlu(record.titlu); setClient(record.client);
        if(record.client_ref) { setClientId(record.client_ref); try { const cData = await pb.collection('clienti').getOne(record.client_ref); if(cData.info_extra) setClientInfoExtra(cData.info_extra); } catch {} }
        if(record.agent_vanzari_ref) setAgentId(record.agent_vanzari_ref);
        setStatus(record.status || ""); setPrioritate(record.prioritate || "");
        
        if(record.termen_limita) setTermenLimitaDate(new Date(record.termen_limita));

        setTipDeadline(record.tip_deadline || "fix");
        
        // LOAD TRANSE
        if(record.transe_livrare && Array.isArray(record.transe_livrare)) {
          const loadedTranse = record.transe_livrare.map((t: DeliveryPart) => ({
            id: t.id || Math.random().toString(36),
            data: t.data ? new Date(t.data) : null,
            detalii: t.detalii || ""
          }));
          setTranseLivrare(loadedTranse);

        }

        setDataStart(record.data_start ? new Date(record.data_start).toISOString().split('T')[0] : "");
        setDescriere(record.descriere || ""); setEsteFerma(!!record.este_ferma); setIbeeId(record.ibee_id || ""); setInProductie(!!record.in_productie); 
        
        setIbeeLink(record.ibee_link || "");
        setValoareTotala(record.valoare_totala != null && record.valoare_totala !== "" ? (typeof record.valoare_totala === "number" ? record.valoare_totala.toLocaleString("ro-RO", { minimumFractionDigits: 2 }) : String(record.valoare_totala)) : "");
        setMonedaValoareTotala(record.moneda_valoare_totala || "EUR");

        // SETAM PATH NAS
        setPathNas(record.path_nas || "");
        setManualPath(record.manual_path || "");
        setPathNasPrint(record.path_nas_print || "");

        if (record.montaj) { setTipLivrare("montaj"); setInfoMontaj(record.info_montaj || ""); } 
        else if (record.livrare_curier) { setTipLivrare("curier"); setDetaliiLivrare(record.info_livrare || ""); } 
        else if (record.info_livrare === "RIDICARE") { setTipLivrare("ridicare"); setDetaliiLivrare(""); } 
        else if (record.info_livrare) { setTipLivrare("livrare"); setDetaliiLivrare(record.info_livrare); } 
        else { setTipLivrare(""); setDetaliiLivrare(""); }
        setLiniiOferta(record.elemente_oferta || []); setTagsUtilaje(record.tags_utilaje || []); prevTagsUtilajeRef.current = record.tags_utilaje || [];
        setTagsPersoane(record.tags_persoane || []);
        const loadedFlux = record.status_flux ? { ...record.status_flux } : {}; setStatusFlux(loadedFlux);
        if(record.planificare_resurse) setPlanificareResurse(record.planificare_resurse);
        const recMontaj = !!record.montaj; const recCurier = !!record.livrare_curier;
        initialDataRef.current = { status: record.status, prioritate: record.prioritate, termenLimita: record.termen_limita, descriere: record.descriere, liniiCount: (record.elemente_oferta || []).length, inProductie: !!record.in_productie, tagsUtilaje: record.tags_utilaje || [], tagsPersoane: record.tags_persoane || [], infoLivrare: record.info_livrare || '', infoMontaj: record.info_montaj || '', montaj: recMontaj, livrareCurier: recCurier };
        initialTagsRef.current = record.tags_persoane || [];
      } catch (e) { console.error("Err load:", e); } finally { setLoading(false);}
    }
    loadData();
    pb.collection('comenzi').subscribe(comandaId, function (e) { if(e.action === 'update') { if(e.record.path_nas) setPathNas(e.record.path_nas); if(e.record.manual_path !== undefined) setManualPath(e.record.manual_path || ""); if(e.record.path_nas_print !== undefined) setPathNasPrint(e.record.path_nas_print || ""); } }).catch(() => {});
    return () => { safeUnsubscribe('comenzi', comandaId); };
  }, [comandaId, esteComandaNoua, router]);

  useEffect(() => {
    if (permLoading) return;
    if (accessLevel === 'none') router.replace(homePage);
  }, [permLoading, homePage, accessLevel, router]);

  if (permLoading) return <div className="p-10 text-slate-500">{t('checking_permissions')}</div>;
  if (accessLevel === 'none') return null;
  // Termenul unei comenzi existente îl stabilește producția; agentul îl poate cere.
  const termenProductie = !esteComandaNoua && !(pb.authStore.record?.roluri as string[] | undefined)?.some(r => ['admin', 'productie'].includes(r));
  const isReadOnly = accessLevel === 'view';
  if (!mounted) return null;
  if (loading) return <div className="p-10 text-slate-500">{t('loading_folder')}</div>;
  const LabelReq = ({ text }: { text: string }) => (<label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">{text} <span className="text-red-500">*</span></label>);

  return (
    <div className="flex min-h-screen bg-slate-50">
        <style jsx global>{`
            .react-datepicker-wrapper { width: 100%; }
            .react-datepicker__input-container input { width: 100%; background: transparent; font-weight: bold; cursor: pointer; outline: none; }
            .day-busy-red { color: #dc2626 !important; font-weight: 900 !important; background-color: #fee2e2 !important; border-radius: 50%; }
            .day-busy-yellow { color: #d97706 !important; font-weight: 900 !important; background-color: #fef3c7 !important; border-radius: 50%; }
            .day-busy-green { color: #16a34a !important; font-weight: 900 !important; background-color: #dcfce7 !important; border-radius: 50%; }
            .day-free { color: #1e293b !important; }
            /* HIGHLIGHT TODAY (FIX) */
            .day-today { 
                border: 2px solid #2563eb !important; 
                font-weight: bold !important;
                background-color: transparent;
            }
            .day-today.day-free { background-color: transparent !important; }
            /* Ascunde scrollbar la câmpurile Client/Titlu din header, păstrând overflow-y: auto pentru măsurare corectă scrollHeight */
            .header-field-no-scrollbar { overflow-y: auto; scrollbar-width: none; -ms-overflow-style: none; }
            .header-field-no-scrollbar::-webkit-scrollbar { display: none; }
        `}</style>

      <Sidebar />
      <main data-order-sheet className="flex-1 min-w-0 w-full md:ml-64 px-4 md:px-8 transition-all duration-300 pt-16 md:pt-8 pb-32">
        {quoteTransferNotice && <p role="status" className="mb-4 rounded-lg border border-indigo-200 bg-indigo-50 p-3 text-sm text-indigo-900">{quoteTransferNotice}</p>}
        <Breadcrumbs items={[{ label: t('orders_breadcrumb'), href: '/comenzi' }, { label: esteComandaNoua ? t('order_new') : (titlu || t('breadcrumb_sheet')), href: esteComandaNoua ? undefined : `/comenzi/${comandaId}` }]} />
        <div className="mb-4 space-y-2 border-b border-slate-200 bg-slate-50 py-2 md:sticky md:top-0 md:z-20 md:py-3">
{!isReadOnly && <SaveFeedback {...save} message={save.message === 'Comanda a fost salvată.' && !save.dirty ? '' : save.message} onDismiss={save.clearMessage} cleanLabel={esteComandaNoua ? 'Comandă nouă' : undefined} />}
<div className="grid min-w-0 items-start gap-2 xl:grid-cols-[minmax(0,1fr)_auto]">
<div data-tour="sheet-identity" className="grid grid-cols-2 md:grid-cols-[1fr_1fr_auto] gap-2 md:gap-4 w-full flex-1 min-w-0">
                    <div className="relative min-w-0 flex flex-col justify-center">
                        <textarea ref={clientTextareaRef} disabled={isReadOnly} placeholder={t('client_required')} value={client} onChange={handleClientChange} onFocus={() => !isReadOnly && setShowClientSuggestions(true)} onBlur={() => setTimeout(() => setShowClientSuggestions(false), 200)} rows={1} className={`header-field-no-scrollbar text-sm font-bold border px-2 md:px-3 rounded-xl placeholder-slate-400 resize-none w-full min-w-0 text-center h-[2.75rem] ${!client ? 'border-red-300' : 'border-slate-200 hover:border-slate-300'} focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none ${isReadOnly ? 'bg-slate-50 text-slate-600 cursor-not-allowed' : 'bg-white'}`} style={{ lineHeight: '1.4', paddingTop: headerClientTwoLines ? 'calc((2.75rem - 2.8em) / 2)' : 'calc((2.75rem - 1.4em) / 2)', paddingBottom: headerClientTwoLines ? 'calc((2.75rem - 2.8em) / 2)' : 'calc((2.75rem - 1.4em) / 2)' }} />
                        {showClientSuggestions && !isReadOnly && client.length > 0 && filteredClients.length > 0 && <div className="absolute top-full left-0 w-full bg-white border border-slate-200 shadow-lg rounded-xl mt-1 z-50 max-h-60 overflow-y-auto">{filteredClients.map(c => <div key={c.id} className="p-2 hover:bg-blue-50 cursor-pointer text-sm border-b border-slate-50 last:border-0" onClick={() => selectClient(c)}><div className="font-bold text-slate-700">{c.nume}</div></div>)}</div>}
                    </div>
                    <div className="min-w-0 flex flex-col justify-center">
                        <textarea ref={titluTextareaRef} disabled={isReadOnly} placeholder={t('title_required')} value={titlu} onChange={e => setTitlu(e.target.value)} rows={1} className={`header-field-no-scrollbar text-sm font-bold border px-2 md:px-3 rounded-xl placeholder-slate-400 resize-none w-full min-w-0 text-center h-[2.75rem] ${!titlu ? 'border-red-300' : 'border-slate-200 hover:border-slate-300'} focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none ${isReadOnly ? 'bg-slate-50 text-slate-600 cursor-not-allowed' : 'bg-white'}`} style={{ lineHeight: '1.4', paddingTop: headerTitluTwoLines ? 'calc((2.75rem - 2.8em) / 2)' : 'calc((2.75rem - 1.4em) / 2)', paddingBottom: headerTitluTwoLines ? 'calc((2.75rem - 2.8em) / 2)' : 'calc((2.75rem - 1.4em) / 2)' }} />
                    </div>
                    <div className="col-span-2 min-w-0 flex flex-col justify-center md:col-span-1 md:min-w-[160px]">
                        <select value={agentId} disabled={isReadOnly} onChange={(e) => setAgentId(e.target.value)} className={`w-full border px-3 pr-10 rounded-xl text-sm font-medium outline-none min-w-0 text-center appearance-none bg-no-repeat h-[2.75rem] ${isReadOnly ? 'cursor-not-allowed opacity-70 bg-slate-50 text-slate-600' : 'bg-white text-slate-700'} ${!agentId ? 'border-red-300' : 'border-slate-200 hover:border-slate-300'} focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20`} style={{ backgroundImage: 'url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' fill=\'none\' viewBox=\'0 0 24 24\' stroke=\'%2364748b\'%3E%3Cpath stroke-linecap=\'round\' stroke-linejoin=\'round\' stroke-width=\'2\' d=\'M19 9l-7 7-7-7\'%3E%3C/path%3E%3C/svg%3E")', backgroundSize: '1.25rem', backgroundPosition: 'right 0.75rem center' }}>
                            <option value="">-- {t('agent_option')} --</option>{agentiList.map(a => <option key={a.id} value={a.id}>{a.nume}</option>)}
                        </select>
                    </div>
                </div>
<div className="flex flex-wrap items-center justify-end gap-2"><OrderSheetTutorial key={comandaId} newOrder={esteComandaNoua} readOnly={isReadOnly} surveyOrder={isSurveyOrder}/><button onClick={() => { if (allowAppNavigation()) router.push('/comenzi'); }} className="rounded-lg min-h-[2.25rem] md:min-h-[2.5rem] px-3 md:px-4 py-1.5 md:py-2 font-bold text-xs md:text-sm bg-slate-50 text-slate-700 border-2 border-slate-300 hover:border-slate-400 hover:bg-slate-100 transition-all flex items-center justify-center gap-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.7),0_1px_2px_rgba(0,0,0,0.06)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_2px_4px_rgba(0,0,0,0.08)] active:shadow-[inset_0_2px_4px_rgba(0,0,0,0.1)]">← {t('back_btn')}</button>{!esteComandaNoua && (
                    <button data-tour="sheet-pdf" onClick={genereazaFisaComanda} disabled={generatingPdf} className="rounded-lg min-h-[2.25rem] md:min-h-[2.5rem] px-3 md:px-4 py-1.5 md:py-2 font-bold text-xs md:text-sm bg-slate-50 text-slate-700 border-2 border-slate-400 hover:border-slate-500 hover:bg-slate-100 transition-all flex items-center justify-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed shadow-[inset_0_1px_0_rgba(255,255,255,0.7),0_1px_2px_rgba(0,0,0,0.06)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_2px_4px_rgba(0,0,0,0.08)] active:shadow-[inset_0_2px_4px_rgba(0,0,0,0.1)]">
                        {generatingPdf ? '⏳...' : '' + t('sheet_btn')}
                    </button>
                )}{!isReadOnly && (<button data-tour="sheet-save" onClick={() => handleSave()} disabled={saving} className="rounded-lg min-h-[2.25rem] md:min-h-[2.5rem] px-3 md:px-4 py-1.5 md:py-2 font-bold text-xs md:text-sm bg-slate-50 text-slate-700 border-2 border-blue-500 hover:border-blue-600 hover:bg-blue-50/50 transition-all flex items-center justify-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed shadow-[inset_0_1px_0_rgba(255,255,255,0.7),0_1px_2px_rgba(0,0,0,0.06)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_2px_4px_rgba(0,0,0,0.08)] active:shadow-[inset_0_2px_4px_rgba(0,0,0,0.1)]">{saving ? '⏳...' : '' + t('save_btn')}</button>)}</div>
</div>
<div data-tour="sheet-deadline" className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-3 md:grid-cols-2"><div>
                        <LabelReq text={t('status')} />
                        <select value={status} disabled={isReadOnly} onChange={e => setStatus(e.target.value)} className={`w-full border p-2 rounded font-bold outline-none bg-slate-50 ${!status && 'border-red-300'} ${isReadOnly ? 'cursor-not-allowed opacity-70' : ''}`}>
                            <option value="">-- {t('choose_option')} --</option>{statusesList.map(s => <option key={s.id} value={s.slug}>{s.nume}</option>)}
                        </select>
                    </div><div>
                        <LabelReq text={t('deadline_label')} />
                        <div className="flex min-w-0 gap-2">
                            <div className="min-w-0 flex-1">
                                <DatePicker
                                    selected={termenLimitaDate}
                                    onChange={(date: Date | null) => setTermenLimitaDate(date)}
                                    disabled={isReadOnly || tipDeadline === 'tbd' || termenProductie}
                                    locale="ro"
                                    dateFormat="dd/MM/yyyy"
                                    placeholderText={tipDeadline === 'in_transe' ? t('date_final') : t('select_date')}
                                    className={`w-full border p-2 rounded bg-slate-50 font-bold outline-none ${esteFerma && !termenLimitaDate && tipDeadline !== 'tbd' && tipDeadline !== 'in_transe' ? 'border-red-300 ring-2 ring-red-100' : ''} ${isReadOnly || tipDeadline === 'tbd' ? 'cursor-not-allowed opacity-70 bg-slate-100' : ''}`}
                                    dayClassName={getDayClassName}
                                    renderDayContents={renderDayContents}
                                />
                            </div>
                            <select 
                                value={tipDeadline} 
                                disabled={isReadOnly || termenProductie} 
                                onChange={e => {
                                    const newVal = e.target.value;
                                    setTipDeadline(newVal);
                                    if(newVal === 'in_transe') {

                                        if(transeLivrare.length === 0) {
                                            setTranseLivrare([{ id: Math.random().toString(36), data: null, detalii: '' }]);
                                        }
                                    }
                                }} 
                                className="w-20 shrink-0 border p-2 rounded text-xs font-bold bg-white focus:border-blue-500 outline-none"
                            >
                                <option value="fix">FIX</option>
                                <option value="estimat">EST</option>
                                <option value="in_transe">{t('transe')}</option>
                                <option value="tbd">TBD</option>
                            </select>
                        </div>
                    </div></div>
<div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">{(ibeeId || numarComanda) && <span className="rounded border border-slate-200 bg-white px-2 py-0.5 font-semibold tabular-nums">{ibeeId ? `#${ibeeId}` : numarComanda}</span>}<span>{inProductie ? sheetText.inProduction : sheetText.outsideProduction}</span>{tipDeadline === 'in_transe' && <button type="button" onClick={() => setActiveSection('general')} className="font-semibold text-indigo-700 underline">{sheetText.tranches} ({transeLivrare.length})</button>}</div>
{!esteComandaNoua && <TermenComanda comanda={comandaId} onSchimbat={() => window.location.reload()}/>}
<OrderSheetTabs hiddenSections={isSurveyOrder?[...surveyOrderHiddenSections,'articole','costuri']:esteComandaNoua?['articole','costuri','estimare']:can('costuri')==='none'?['costuri']:[]} active={activeSection} onChange={s => { setActiveSection(s); if (s === 'estimare') setEstimareDeschisa(true); }} locale={locale} fileCount={simulari.length}
  actions={<div className="flex flex-wrap items-center gap-x-1 gap-y-1"><div data-tour="sheet-flux" role="group" aria-label={t('control_flux')} className="flex flex-wrap items-center"><FluxMic nume={t('flux_grafica')} stare={statusFlux['aprobare_grafica']} blocat={isReadOnly} onSchimba={s => schimbaFlux('aprobare_grafica', t('flux_grafica'), s)}/><FluxMic nume={t('flux_proiectare')} stare={statusFlux['proiectare']} blocat={isReadOnly} onSchimba={s => schimbaFlux('proiectare', t('flux_proiectare'), s)}/><FluxMic nume={t('flux_dtp')} stare={statusFlux['dtp']} blocat={isReadOnly} onSchimba={s => schimbaFlux('dtp', t('flux_dtp'), s)}/><FluxMic nume={t('flux_aprov')} stare={statusFlux['aprovizionare']} blocat={isReadOnly} onSchimba={s => schimbaFlux('aprovizionare', t('flux_aprov'), s)}/></div>{!isReadOnly && !esteComandaNoua && (<button disabled={saving} onClick={() => handleSave(!inProductie)} className={`ml-1 rounded-lg px-2.5 py-1.5 font-bold text-xs  bg-slate-50 text-slate-700 border-2 transition-all flex items-center justify-center gap-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.7),0_1px_2px_rgba(0,0,0,0.06)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_2px_4px_rgba(0,0,0,0.08)] active:shadow-[inset_0_2px_4px_rgba(0,0,0,0.1)] ${inProductie ? 'border-amber-400 hover:border-amber-500 hover:bg-amber-50/50' : 'border-slate-400 hover:border-slate-500 hover:bg-slate-100'}`}>{inProductie ? '' + t('prod_btn') : '' + t('plan_btn')}</button>)}</div>}/>
{isSurveyOrder&&<span className="rounded border border-cyan-300 bg-cyan-50 px-3 py-1 text-xs font-semibold text-cyan-800">Comandă de releveu · formular simplificat</span>}{!esteComandaNoua&&<OrderSurveyLink order={comandaId}/>}
</div>
<div className="min-w-0">
<OrderSheetPanel section="general" active={activeSection}>
<div data-tour="sheet-commercial" className="rounded-xl border border-slate-200 bg-white p-4 md:p-5"><h2 className="mb-3 text-sm font-semibold text-slate-700">{sheetText.commercial}</h2><div className="grid grid-cols-1 gap-4 md:grid-cols-2"><div>
                        <LabelReq text={t('priority')} />
                        <select value={prioritate} disabled={isReadOnly} onChange={e => setPrioritate(e.target.value)} className={`w-full border p-2 rounded font-bold outline-none bg-slate-50 ${!prioritate && 'border-red-300'} ${isReadOnly ? 'cursor-not-allowed opacity-70' : ''}`}>
                            <option value="">-- {t('choose_option')} --</option>{prioritiesList.map(p => <option key={p.id} value={p.slug}>{p.nume}</option>)}
                        </select>
                    </div><div>
                        <LabelReq text={t('start_date')} />
                        <DatePicker
                            selected={dataStart ? new Date(dataStart + "T12:00:00") : null}
                            onChange={(date: Date | null) => !isReadOnly && setDataStart(date ? date.toISOString().split("T")[0] : "")}
                            disabled={isReadOnly}
                            locale="ro"
                            dateFormat="dd/MM/yyyy"
                            placeholderText={t('select_date')}
                            className={`w-full border p-2 rounded font-bold outline-none ${!isReadOnly ? "bg-slate-50 border-slate-300 hover:border-blue-400" : "bg-slate-100 text-slate-500 cursor-not-allowed"}`}
                        />
                    </div></div>{tipDeadline === 'in_transe' && (
                    <div className="mt-4 pt-4 border-t border-slate-200">
                        <div className="flex items-center justify-between mb-3">
                            <span className="text-xs font-bold text-slate-600 uppercase">{t('transe_intermediate')}</span>
                            {!isReadOnly && (
                                <button 
                                    type="button"
                                    onClick={() => setTranseLivrare([...transeLivrare, { id: Math.random().toString(36), data: null, detalii: '' }])}
                                    className="text-xs bg-blue-500 text-white px-3 py-1.5 rounded hover:bg-blue-600 transition font-bold"
                                >
                                    + {t('add_transe')}
                                </button>
                            )}
                        </div>
                        <div className="flex gap-3 overflow-x-auto pb-2">
                            {transeLivrare.map((transa, idx) => (
                                <div key={transa.id} className="flex-shrink-0 w-64 bg-slate-50 p-3 rounded-lg border border-slate-200 shadow-sm">
                                    <div className="flex items-center justify-between mb-2">
                                        <span className="text-xs font-bold text-slate-700">{t('transe_n')} #{idx + 1}</span>
                                        {!isReadOnly && (
                                            <button
                                                type="button"
                                                onClick={() => setTranseLivrare(transeLivrare.filter(t => t.id !== transa.id))}
                                                className="text-red-500 hover:text-red-700 font-bold text-sm"
                                                title={t('delete_title')}
                                            >
                                                ✕
                                            </button>
                                        )}
                                    </div>
                                    <DatePicker
                                        selected={transa.data}
                                        onChange={(date: Date | null) => {
                                            const updated = [...transeLivrare];
                                            updated[idx].data = date;
                                            setTranseLivrare(updated);
                                        }}
                                        disabled={isReadOnly}
                                        locale="ro"
                                        dateFormat="dd/MM/yyyy"
                                        placeholderText={t('delivery_date')}
                                        className="w-full border p-2 rounded text-sm font-bold mb-2 outline-none bg-white"
                                    />
                                    <input
                                        type="text"
                                        value={transa.detalii}
                                        onChange={e => {
                                            const updated = [...transeLivrare];
                                            updated[idx].detalii = e.target.value;
                                            setTranseLivrare(updated);
                                        }}
                                        disabled={isReadOnly}
                                        placeholder={t('details_ex_placeholder')}
                                        className="w-full border p-2 rounded text-sm outline-none bg-white"
                                    />
                                </div>
                            ))}
                        </div>
                    </div>
                )}</div>
<div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"><div className="min-w-0 space-y-4"><section data-tour="sheet-identification" className="rounded-xl border border-slate-200 bg-white p-4"><h2 className="text-sm font-semibold text-slate-700">{sheetText.identification}</h2><div className="mt-3 space-y-3">{(serie.numar || numarComanda) && (esteComandaNoua ? <NumarSerie serie={serie}/> : <p className="text-sm font-bold tabular-nums text-slate-900">{numarComanda}</p>)}<div className="flex gap-2 md:gap-3 items-center flex-wrap">
                {!esteComandaNoua ? (
                    <>
                        {isReadOnly ? (
                            ibeeId ? (
                                <div className="flex items-center gap-1"><span className="bg-green-100 text-green-700 text-xs px-2 py-1 rounded border border-green-200 font-bold">{ibeeId}</span>{ibeeLink && (<a href={ibeeLink} target="_blank" rel="noopener noreferrer" className="bg-blue-50 text-blue-600 p-1 rounded border border-blue-200 hover:bg-blue-100 transition" title={t('open_ibee')}><ExternalLink size={14} /></a>)}</div>
                            ) : (
                                <span className="bg-yellow-100 text-yellow-700 text-xs px-2 py-1 rounded border border-yellow-200 font-bold">{t('quote_badge')}</span>
                            )
                        ) : (
                            <div className="flex items-center gap-1 flex-wrap">
                                <label className="text-xs font-bold text-slate-500 uppercase">IBEE</label>
                                <input type="text" placeholder={t('quote_badge')} value={ibeeId} onChange={e => setIbeeId(e.target.value)} className="border border-slate-300 bg-white rounded px-2 py-1 w-24 text-sm font-mono font-bold text-slate-800 placeholder-slate-400 focus:ring-2 focus:ring-blue-400 focus:border-blue-400 outline-none" title={t('edit_ibee_hint') || 'Modifică numărul IBEE; salvează cu butonul pentru a actualiza peste tot (Gantt, operator, listă)'} />
                                {ibeeId && <span className="text-slate-400 text-xs">→ Gantt, operator, listă se actualizează la Salvare</span>}
                                {ibeeLink && <a href={ibeeLink} target="_blank" rel="noopener noreferrer" className="bg-blue-50 text-blue-600 p-1 rounded border border-blue-200 hover:bg-blue-100 transition" title={t('open_ibee')}><ExternalLink size={14} /></a>}
                            </div>
                        )}
                        {vedePret && valoareTotala ? (
                            <span className="bg-slate-100 text-slate-700 text-xs px-2 py-1 rounded border border-slate-200 font-semibold" title={t('total_value_placeholder') + (monedaValoareTotala ? ` (${monedaValoareTotala})` : '')}>Σ {valoareTotala} <span className="text-slate-500 font-bold">{monedaValoareTotala}</span></span>
                        ) : null}
                    </>
                ) : (
                    <div className="flex items-center gap-3 bg-blue-50 p-2 rounded-md border border-blue-100 w-fit">
                        <label className="flex items-center gap-2 cursor-pointer select-none"><input type="checkbox" checked={esteFerma} onChange={e => setEsteFerma(e.target.checked)} className="w-4 h-4 text-blue-600 rounded" /><span className="text-sm font-bold text-slate-700">{t('farm')}</span></label>
                        {esteFerma && (<div className="flex items-center gap-2"><input type="text" placeholder="IBEE..." value={ibeeId} onChange={e => setIbeeId(e.target.value)} className="border-b border-blue-300 bg-transparent outline-none w-28 text-sm font-mono font-bold text-slate-800 placeholder-blue-300 px-1" />{ibeeLink && <a href={ibeeLink} target="_blank" className="text-blue-600 hover:text-blue-800 bg-white p-1 rounded-full shadow-sm"><ExternalLink size={14} /></a>}</div>)}
                        {vedePret && !arePreturi && (esteFerma || valoareTotala) && (
                            <div className="flex items-center gap-1">
                                <input type="text" placeholder={t('total_value_placeholder')} value={valoareTotala} onChange={e => setValoareTotala(e.target.value)} className="border-b border-slate-300 bg-transparent outline-none w-32 text-sm font-semibold text-slate-700 placeholder-slate-400 px-1" />
                                <select value={monedaValoareTotala} onChange={e => setMonedaValoareTotala(e.target.value)} className="border-b border-slate-300 bg-transparent outline-none text-sm font-bold text-slate-600 py-0.5" title={t('currency_ibee_hint')}>
                                    <option value="EUR">EUR</option>
                                    <option value="RON">RON</option>
                                </select>
                            </div>
                        )}
                    </div>
                )}
            </div>{!isReadOnly && !esteFerma && !esteComandaNoua && status !== 'anulata' && (<div><TransformaInFerma comandaId={comandaId} numeVechi={numeFolderCotatie} client={client} titlu={titlu} onSuccess={() => window.location.reload()} /></div>)}{esteComandaNoua ? vedePret && !isSurveyOrder && <label className="inline-flex cursor-pointer items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={cerPostcalcul} onChange={e => setCerPostcalcul(e.target.checked)}/><span className="font-medium text-slate-800">Cer postcalcul</span></label> : !isSurveyOrder && <CerePostcalcul comanda={comandaId} blocat={isReadOnly}/>}</div></section>
{!isSurveyOrder&&!esteComandaNoua&&<div data-tour="sheet-articles"><PreturiArticole comanda={comandaId} blocat={isReadOnly} onModifica={() => setActiveSection('articole')}/></div>}{!isSurveyOrder&&esteComandaNoua&&<div data-tour="sheet-articles" className="bg-white rounded-2xl shadow-card border border-slate-200/80 overflow-hidden transition-shadow duration-200">
                        <div className="bg-slate-100 p-3 border-b"><span className="font-bold text-slate-700">Articole <span className="text-red-500">*</span></span></div>
                        {/* Mobil: listă carduri */}
                        <div className="md:hidden p-3 space-y-3">
                            {liniiOferta.map((l, i) => (
                                <div key={l.id} className="bg-slate-50 rounded-lg border border-slate-200 p-3 space-y-2">
                                    <div className="flex items-start justify-between gap-2">
                                        <span className="text-xs font-bold text-slate-400 shrink-0">#{i + 1}</span>
                                        {!isReadOnly && <button onClick={() => stergeLinie(l.id)} className="text-red-400 hover:text-red-600 font-bold text-sm shrink-0">×</button>}
                                    </div>
                                    <input type="text" disabled={isReadOnly} className={`w-full bg-white border border-slate-200 rounded px-2 py-2 text-sm font-bold text-slate-700 outline-none focus:border-blue-400 ${isReadOnly ? 'cursor-not-allowed' : ''}`} value={l.denumire} onChange={e => updateLinie(l.id, 'denumire', e.target.value)} placeholder="Denumire articol..." />
                                    <div className="flex gap-2">
                                        <input type="number" disabled={isReadOnly} className={`w-20 text-center bg-white border border-slate-200 rounded px-2 py-2 text-sm font-bold outline-none focus:border-blue-400 ${isReadOnly ? 'cursor-not-allowed' : ''}`} value={l.cantitate} onChange={e => updateLinie(l.id, 'cantitate', Number(e.target.value))} />
                                        <select disabled={isReadOnly} className={`flex-1 bg-white border border-slate-200 rounded px-2 py-2 text-sm font-medium outline-none focus:border-blue-400 ${isReadOnly ? 'cursor-not-allowed' : ''}`} value={l.um || 'buc'} onChange={e => updateLinie(l.id, 'um', e.target.value)}>
                                            <option value="buc">buc</option><option value="set">set</option><option value="mp">mp</option><option value="ml">ml</option><option value="role">role</option>
                                        </select>
                                    </div>
                                    <input type="text" disabled={isReadOnly} className={`w-full bg-white/80 text-xs text-slate-500 rounded px-2 py-1.5 border border-slate-100 outline-none focus:border-blue-200 ${isReadOnly ? 'cursor-not-allowed' : ''}`} value={l.descriere || ''} onChange={e => updateLinie(l.id, 'descriere', e.target.value)} placeholder="Descriere suplimentară..." />
                                    {vedePret && <CampuriPret card nume={l.denumire} cantitate={l.cantitate} pret={preturi[l.id] || 0} blocat={isReadOnly} onPret={p => setPreturi(x => ({ ...x, [l.id]: p }))}/>}
                                </div>
                            ))}
                            {!isReadOnly && <button onClick={adaugaLinie} className="w-full py-2.5 text-sm text-blue-600 font-bold border border-dashed border-blue-300 rounded-lg hover:bg-blue-50">+ Adaugă rând</button>}
                        </div>
                        {/* Desktop: tabel */}
                        <div className="hidden md:block p-4 overflow-x-auto">
                            <table className="w-full text-sm min-w-[450px]">
                                <thead>
                                    <tr className="text-slate-400 text-xs uppercase text-left border-b">
                                        <th className="pb-2 w-10">#</th>
                                        <th className="pb-2 min-w-[120px]">Articol</th>
                                        <th className="pb-2 w-16 text-center">Cant.</th>
                                        <th className="pb-2 w-20 text-center">Tip</th>
                                        {vedePret && <><th className="w-28 px-1.5 pb-2 text-right">Preț/buc</th><th className="w-32 px-1.5 pb-2 text-right">Preț/tiraj</th></>}
                                        <th className="w-8"></th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {liniiOferta.map((l, i) => (
                                        <React.Fragment key={l.id}>
                                            <tr>
                                                <td className="py-2 text-slate-400 align-top pt-3">{i+1}</td>
                                                <td className="py-2 align-top"><input type="text" disabled={isReadOnly} className={`w-full bg-transparent border-b border-transparent focus:border-blue-300 outline-none font-bold text-slate-700 ${isReadOnly ? 'cursor-not-allowed' : ''}`} value={l.denumire} onChange={e => updateLinie(l.id, 'denumire', e.target.value)} placeholder="Denumire..." /></td>
                                                <td className="py-2 align-top"><input type="number" disabled={isReadOnly} className={`w-full text-center bg-transparent border-b border-transparent focus:border-blue-300 outline-none ${isReadOnly ? 'cursor-not-allowed' : ''}`} value={l.cantitate} onChange={e => updateLinie(l.id, 'cantitate', Number(e.target.value))} /></td>
                                                <td className="py-2 align-top">
                                                    <select disabled={isReadOnly} className={`w-full text-center bg-transparent border-b border-transparent focus:border-blue-300 outline-none text-xs ${isReadOnly ? 'cursor-not-allowed' : ''}`} value={l.um || 'buc'} onChange={e => updateLinie(l.id, 'um', e.target.value)}>
                                                        <option value="buc">buc</option><option value="set">set</option><option value="mp">mp</option><option value="ml">ml</option><option value="role">role</option>
                                                    </select>
                                                </td>
                                                {vedePret && <CampuriPret nume={l.denumire} cantitate={l.cantitate} pret={preturi[l.id] || 0} blocat={isReadOnly} onPret={p => setPreturi(x => ({ ...x, [l.id]: p }))}/>}
                                                <td className="py-2 text-right align-top pt-1">{!isReadOnly && <button onClick={() => stergeLinie(l.id)} className="text-red-300 hover:text-red-500 font-bold">×</button>}</td>
                                            </tr>
                                            <tr><td></td><td colSpan={vedePret ? 6 : 4} className="pb-3 pt-0"><input type="text" disabled={isReadOnly} className={`w-full bg-slate-50 text-xs text-slate-500 p-1 rounded border border-transparent focus:border-blue-200 outline-none ${isReadOnly ? 'cursor-not-allowed' : ''}`} value={l.descriere || ''} onChange={e => updateLinie(l.id, 'descriere', e.target.value)} placeholder="Descriere suplimentară..." /></td></tr>
                                        </React.Fragment>
                                    ))}
                                </tbody>
                            </table>
                            {!isReadOnly && <button onClick={adaugaLinie} className="mt-4 text-sm text-blue-600 font-bold hover:underline">+ Adaugă rând</button>}
                        </div>
                        {vedePret && liniiOferta.length > 0 && <TotaluriArticole linii={liniiOferta.map(l => ({ cantitate: l.cantitate, pret: preturi[l.id] || 0 }))} tva={firma?.tva ?? 21} moneda={moneda} curs={firma?.curs || 0} blocat={isReadOnly} onMoneda={schimbaMoneda}/>}
                    </div>}<div data-tour="sheet-details" className="bg-white rounded-2xl shadow-card border border-slate-200/80 overflow-hidden transition-shadow duration-200">
                        <div className="bg-slate-100 p-3 border-b font-bold text-slate-700 text-sm">Detalii (Text Liber)</div>
                        <div className="p-4 space-y-3">
                            <textarea 
                                disabled={isReadOnly} 
                                className={`shape-card w-full min-w-0 p-3 h-32 outline-none text-sm resize-y border border-slate-200 focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20 transition box-border ${isReadOnly ? 'bg-slate-50 text-slate-600 cursor-not-allowed' : ''}`} 
                                value={descriere} 
                                onChange={e => setDescriere(e.target.value)} 
                                placeholder="Specificații opționale..."
                                onPaste={async (e) => {
                                    if (esteComandaNoua || isReadOnly || !e.clipboardData) return;
                                    const items = e.clipboardData.items;
                                    for (let i = 0; i < items.length; i++) {
                                        if (items[i].type.indexOf('image') !== -1) {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            const file = items[i].getAsFile();
                                            if (file) await uploadSimulare(file);
                                            break;
                                        }
                                    }
                                }}
                            />
                            {!esteComandaNoua && !isReadOnly && (
                                <div
                                    className={`rounded-lg border-2 border-dashed p-4 text-center transition ${dragActiveDetalii ? 'border-blue-500 bg-blue-50' : 'border-slate-200 bg-slate-50/50 hover:border-slate-300 hover:bg-slate-50'}`}
                                    onDragEnter={handleDragDetalii}
                                    onDragOver={(e) => { e.preventDefault(); handleDragDetalii(e); }}
                                    onDragLeave={handleDragDetalii}
                                    onDrop={handleDrop}
                                    title="Trage imagini aici sau lipește (Ctrl+V) în câmpul de mai sus"
                                >
                                    <UploadCloud size={24} className={`mx-auto mb-1 ${dragActiveDetalii ? 'text-blue-500' : 'text-slate-400'}`} />
                                    <p className="text-xs text-slate-500 font-medium">Trage imagini/PDF aici sau <kbd className="bg-white border border-slate-300 px-1.5 py-0.5 rounded text-[10px]">Ctrl+V</kbd> în câmpul de text</p>
                                    <p className="text-[10px] text-slate-400 mt-0.5">Se adaugă la Referințe vizuale</p>
                                </div>
                            )}
                        </div>
                    </div>{!isSurveyOrder&&!esteComandaNoua&&<details className="rounded-xl border border-slate-200 bg-white" onToggle={e => setArataPregatire(e.currentTarget.open)}><summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-slate-700">Pregătire producție</summary>{arataPregatire&&<ProductionReadiness orderId={comandaId} active={activeSection === 'general'} draft={save.dirty} locale={locale} productionPath={manualPath} printPath={pathNasPrint} description={descriere} articleCount={liniiOferta.length} flux={statusFlux} plans={planificareResurse} onSection={setActiveSection} />}</details>}</div><div className="min-w-0 space-y-4"><div data-tour="sheet-tags"><div className={`bg-white rounded-2xl shadow-card border border-slate-200/80 p-3 md:p-4 transition-shadow duration-200 ${isReadOnly ? 'pointer-events-none opacity-80' : ''}`}>
                        <h3 className="font-bold text-slate-700 text-sm md:text-base mb-3 md:mb-4 border-b pb-2">Etichete</h3>{!isReadOnly && <div className="mb-4"><select data-tour="sheet-preset" aria-label={locale === 'en' ? 'Choose workflow' : 'Alege workflow'} defaultValue="" onChange={(e) => applyPreset(e.target.value)} className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-600 outline-none focus:border-blue-500"><option value="">{locale === 'en' ? 'Choose workflow' : 'Alege workflow'}</option>{presetsList.map(p => <option key={p.id} value={p.id}>{p.nume}</option>)}</select></div>}
                        <div className="mb-4"><label className="text-xs font-bold text-slate-400 block mb-1">Departamente</label><SmartTagInput category="utilaj" value={tagsUtilaje} onChange={setTagsUtilaje} placeholder="Caută departament..." /></div>
                        <div><label className="text-xs font-bold text-slate-400 block mb-1">Persoane</label><SmartTagInput category="persoana" value={tagsPersoane} onChange={setTagsPersoane} placeholder="Caută persoană..." /></div>
                    </div></div>{!isSurveyOrder&&<div data-tour="sheet-logistics"><div className="bg-white rounded-2xl shadow-card border border-slate-200/80 p-3 md:p-4 transition-shadow duration-200 overflow-hidden min-w-0">
                        <h3 className="font-bold text-slate-700 text-sm md:text-base mb-3 md:mb-4 border-b pb-2">Logistică <span className="text-red-500">*</span></h3>
                        <div className="flex flex-col gap-3 min-w-0">
                            <label className={`flex items-center cursor-pointer min-w-0 ${isReadOnly ? 'cursor-not-allowed' : ''}`}><input disabled={isReadOnly} type="radio" name="logistica" className="mr-2 shrink-0" checked={tipLivrare === 'livrare'} onChange={() => setTipLivrare('livrare')} /><span className="text-sm font-bold text-slate-700">Livrare</span></label>
                            {tipLivrare === 'livrare' && <div className="min-w-0 w-full pl-6 flex items-start gap-2"><textarea disabled={isReadOnly} className={`flex-1 min-w-0 max-w-full border p-2 text-sm bg-slate-50 box-border ${isReadOnly ? 'cursor-not-allowed' : ''}`} rows={2} value={detaliiLivrare} onChange={e => setDetaliiLivrare(e.target.value)} placeholder="Detalii livrare..." />{!isReadOnly && <button type="button" onClick={() => setAddressModalType('livrare')} className="shrink-0 p-2 text-slate-500 hover:bg-slate-100 rounded-lg border border-slate-200" title="Adresă pe hartă"><MapPin size={18} /></button>}</div>}

                            <label className={`flex items-center cursor-pointer min-w-0 ${isReadOnly ? 'cursor-not-allowed' : ''}`}><input disabled={isReadOnly} type="radio" name="logistica" className="mr-2 shrink-0" checked={tipLivrare === 'curier'} onChange={() => setTipLivrare('curier')} /><span className="text-sm font-bold text-slate-700">Livrare Curier</span></label>
                            {tipLivrare === 'curier' && <div className="min-w-0 w-full pl-6 flex items-start gap-2"><textarea disabled={isReadOnly} className={`flex-1 min-w-0 max-w-full border p-2 text-sm bg-yellow-50 box-border ${isReadOnly ? 'cursor-not-allowed' : ''}`} rows={2} value={detaliiLivrare} onChange={e => setDetaliiLivrare(e.target.value)} placeholder="Adresă livrare..." />{!isReadOnly && <button type="button" onClick={() => setAddressModalType('livrare')} className="shrink-0 p-2 text-slate-500 hover:bg-slate-100 rounded-lg border border-slate-200" title="Adresă pe hartă"><MapPin size={18} /></button>}</div>}

                            <label className={`flex items-center cursor-pointer min-w-0 ${isReadOnly ? 'cursor-not-allowed' : ''}`}><input disabled={isReadOnly} type="radio" name="logistica" className="mr-2 shrink-0" checked={tipLivrare === 'ridicare'} onChange={() => setTipLivrare('ridicare')} /><span className="text-sm font-bold text-slate-700">Ridicare Sediu</span></label>

                            <label className={`flex items-center cursor-pointer min-w-0 ${isReadOnly ? 'cursor-not-allowed' : ''}`}><input disabled={isReadOnly} type="radio" name="logistica" className="mr-2 shrink-0" checked={tipLivrare === 'montaj'} onChange={() => setTipLivrare('montaj')} /><span className="text-sm font-bold text-slate-700">Montaj</span></label>
                            {tipLivrare === 'montaj' && <div className="min-w-0 w-full pl-6 flex items-start gap-2"><textarea disabled={isReadOnly} className={`flex-1 min-w-0 max-w-full border p-2 text-sm bg-blue-50 box-border ${isReadOnly ? 'cursor-not-allowed' : ''}`} rows={2} value={infoMontaj} onChange={e => setInfoMontaj(e.target.value)} placeholder="Detalii montaj..." />{!isReadOnly && <button type="button" onClick={() => setAddressModalType('montaj')} className="shrink-0 p-2 text-slate-500 hover:bg-slate-100 rounded-lg border border-slate-200" title="Adresă pe hartă"><MapPin size={18} /></button>}</div>}
                        </div>
                    </div></div>}{!isSurveyOrder&&!esteComandaNoua&&<LivrariComanda comanda={comandaId} client={client} adresa={detaliiLivrare}/>}{!esteComandaNoua && <div data-tour="sheet-discussion" className="bg-white rounded-2xl shadow-card border border-slate-200/80 overflow-hidden"><div className="bg-slate-100 p-3 border-b border-slate-200 font-bold text-slate-700 text-sm">Comentarii & Fișiere</div><div className="px-3 py-2 empty:hidden"><OperatorReportsButton orderId={comandaId}/></div><div className="p-0 border-b border-slate-100"><ChatComanda comandaId={comandaId} /></div></div>}{!esteComandaNoua && <Istoric entitate="comanda" id={comandaId}/>}</div></div>
</OrderSheetPanel>
{!isSurveyOrder&&!esteComandaNoua&&<OrderSheetPanel section="articole" active={activeSection}><ArticoleComanda comanda={comandaId}/></OrderSheetPanel>}
{!isSurveyOrder&&!esteComandaNoua&&<OrderSheetPanel section="estimare" active={activeSection}>{estimareDeschisa&&<EstimareComanda comanda={comandaId} cerere={cerereRef} blocat={isReadOnly}/>}</OrderSheetPanel>}
{!isSurveyOrder&&!esteComandaNoua&&can('costuri')!=='none'&&<OrderSheetPanel section="costuri" active={activeSection}><CosturiComanda comanda={comandaId}/></OrderSheetPanel>}
<OrderSheetPanel section="fisiere" active={activeSection}>{esteComandaNoua && <p data-tour="sheet-files" className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-500">{sheetText.saveFirst}</p>}{!esteComandaNoua && (
                    <div className="grid min-w-0 grid-cols-1 items-start gap-4 xl:grid-cols-2">
                        <div data-tour="sheet-files" className="space-y-4">
                            <DosarComanda comanda={comandaId} blocat={isReadOnly}/>
                        </div>
                        
                        <div data-tour="sheet-references"
                            className={`relative bg-slate-100 border-2 border-dashed border-slate-300 rounded-2xl p-6 text-center group focus-within:border-blue-400 focus-within:bg-blue-50 transition-all duration-200 ${dragActive ? 'border-blue-500 bg-blue-50' : ''} ${!isReadOnly ? 'cursor-pointer' : ''}`} 
                            tabIndex={0} 
                            title={isReadOnly ? undefined : "Click, Ctrl+V sau Drag & Drop pentru mai multe fișiere"}
                            onClick={() => { if (!isReadOnly && !esteComandaNoua) referinteFileInputRef.current?.click(); }}
                            onDragEnter={handleDrag} onDragOver={handleDrag} onDragLeave={handleDrag} onDrop={handleDrop}
                        >
                            <input
                              ref={referinteFileInputRef}
                              type="file"
                              multiple
                              accept={referinteVizualeAcceptAttr()}
                              className="hidden"
                              onChange={handleReferinteFilesSelected}
                            />
                            {!isReadOnly && (
                              <div className="absolute top-3 left-3 flex items-center gap-2 z-10">
                                <button type="button" onClick={(e) => { e.stopPropagation(); adaugaSeparator(); }} className="py-1.5 px-2.5 rounded-xl border border-slate-300 bg-slate-50 hover:border-amber-400 hover:bg-amber-50 flex items-center justify-center gap-1 text-slate-500 hover:text-amber-700 text-[10px] font-medium shadow-sm" title="Adaugă separator în PDF">
                                    + Separator
                                </button>
                                <button type="button" onClick={(e) => { e.stopPropagation(); stergeToateReferintele(); }} className="py-1.5 px-2.5 rounded-xl border border-slate-300 bg-slate-50 hover:border-red-300 hover:bg-red-50 flex items-center justify-center gap-1 text-slate-500 hover:text-red-700 text-[10px] font-medium shadow-sm" title="Șterge toate fișierele (păstrează separatoarele)">
                                    Sterge tot
                                </button>
                              </div>
                            )}
                            <div className="text-3xl mb-2 flex justify-center gap-2">
                                <UploadCloud size={32} className={dragActive ? 'text-blue-500' : 'text-slate-400'} />
                            </div>
                            <h3 className="font-bold text-slate-600">Referințe Vizuale Producție</h3>
                            <p className="text-xs text-slate-400 mb-4">
                              {isReadOnly
                                ? 'Ordinea fișierelor (inclusă în fișa PDF).'
                                : <>Trage <b>mai multe fișiere</b> odată, apasă pe zonă, <b>Ctrl+V</b> sau selectează din dialog.<br/>Acceptă imagini, PDF și PowerPoint. Reordonează cu drag &amp; drop. Poți adăuga <b>separatoare</b> (pagini cu titlu în PDF).</>}
                            </p>
                            {uploadingReferinte && (
                              <p className="text-sm text-blue-600 font-medium mb-3 animate-pulse">Se încarcă fișierele...</p>
                            )}

                            <div className="text-left mt-2" onClick={(e) => e.stopPropagation()}>
                              <DndContext sensors={referinteSensors} collisionDetection={closestCenter} onDragEnd={handleReferinteDragEnd}>
                                <SortableContext
                                  items={referinteList.map((item) => item.id)}
                                  strategy={verticalListSortingStrategy}
                                >
                                  <ReferinteVizualeSortableList
                                    items={referinteList}
                                    isReadOnly={isReadOnly}
                                    onOpenFile={openReferintaViewer}
                                    onDeleteFile={stergeSimulare}
                                    onUpdateSeparator={actualizeazaSeparator}
                                    onDeleteSeparator={stergeSeparator}
                                  />
                                </SortableContext>
                              </DndContext>
                            </div>
                        </div>
                    </div>
                )}</OrderSheetPanel>
</div>
{addressModalType && (
                        <AddressModalComanda
                            type={addressModalType}
                            value={addressModalType === 'livrare' ? detaliiLivrare : infoMontaj}
                            onSave={async (v) => {
                                const val = v || ' ';
                                if (addressModalType === 'livrare') {
                                    setDetaliiLivrare(v);
                                    if (!esteComandaNoua) await pb.collection('comenzi').update(comandaId, { info_livrare: val });
                                } else {
                                    setInfoMontaj(v);
                                    if (!esteComandaNoua) await pb.collection('comenzi').update(comandaId, { info_montaj: val });
                                }
                                setAddressModalType(null);
                            }}
                            onClose={() => setAddressModalType(null)}
                        />
                    )}

        {esteComandaNoua && <AlegeSerie serie={serie}/>}
        {viewerOpen && simulari.length > 0 && (
            <ReferinteVizualeViewer
                items={simulari}
                initialIndex={viewerIndex}
                getFileUrl={(s) => (typeof pb.files.getURL === 'function' ? pb.files.getURL(s, s.imagine) : pb.files.getUrl(s, s.imagine))}
                onClose={() => setViewerOpen(false)}
                onDelete={stergeSimulare}
            />
        )}
      </main>
    </div>
  );
}
