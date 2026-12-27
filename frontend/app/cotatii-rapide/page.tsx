"use client";

import { useSetariFirma } from '@/lib/setariFirma';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Sparkles, Send, Paperclip, FolderOpen, Save, SlidersHorizontal, RotateCcw, Settings, LoaderCircle, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import { prepareQuoteOrder, storeQuoteOrder } from '@/lib/quickQuoteOrder';
import QuickQuoteEstimate from '@/components/QuickQuoteEstimate';
import QuickQuoteAttachmentPreview from '@/components/QuickQuoteAttachmentPreview';
import { appendQuoteAttachments, quoteClipboardImages } from '@/lib/quickQuoteAttachments';
import QuickQuoteTextExport from '@/components/QuickQuoteTextExport';
import QuickQuoteImages, { QuoteImagePreview, type QuoteImageRequest } from '@/components/QuickQuoteImages';
import { MAX_QUOTE_IMAGES, chatQuoteImageIntent, isQuoteImageFollowup, pendingQuoteImagePromise, resolveQuoteChatImageRequest, type QuoteImage, type QuoteChatImageRequest } from '@/lib/quickQuoteImages';
import { blobDataUrl, getQuoteImage, putQuoteImage, imageReference } from '@/lib/quickQuoteImageStore';
import { downloadQuickQuoteExcel, quickQuoteExportProducts } from '@/lib/quickQuoteExports';
import { restoreQuoteUsage, usdCost, type QuoteUsage } from '@/lib/quickQuoteUsage';
import QuickQuoteRulesDialog from '@/components/QuickQuoteRulesDialog';
import useQuickQuoteRuleSync from '@/components/useQuickQuoteRuleSync';
import QuickQuoteBnrRate from '@/components/QuickQuoteBnrRate';
import QuickQuotePricingEditor from '@/components/QuickQuotePricing';
import QuickQuoteDraftsDialog from '@/components/QuickQuoteDraftsDialog';
import QuickQuoteActions from '@/components/QuickQuoteActions';
import { DEFAULT_QUOTE_RULES, applyQuotePricePolicy, restoreQuoteRules, restoreSavedQuoteSelections, activeQuoteRules, type QuickQuoteRules } from '@/lib/quickQuoteRules';
import { quoteRulesKey, readQuoteDraftLibrary, saveQuoteDraft, restoreQuoteSnapshot, type QuoteSnapshot, type SavedQuickDraft } from '@/lib/quickQuoteDrafts';
import QuickQuoteCatalogDialog, { type QuoteCatalogCreation, type QuoteCatalogCreationValues } from '@/components/QuickQuoteCatalogDialog';
import AddMaterialToMagazieModal from '@/components/AddMaterialToMagazieModal';
import type { MaterialCreationResult } from '@/lib/materialCreation';
import { restoreQuoteSources } from '@/lib/quickQuoteSources';
import StandardQuoteComposer from '@/components/StandardQuoteComposer';
import { useAuth } from '@/context/AuthProvider';
import pb from '@/lib/pocketbase';
import { EMPTY_QUICK_DRAFT, QUICK_FILE_TYPES, quickItemErrors, quickItemTotal, rowFromCatalog, type QuickDraft, type QuickRow, type QuoteCatalog, type QuoteMessage } from '@/lib/quickQuotes';
import { generateStandardQuote, persistStandardQuote, downloadQuoteBlob } from '@/lib/standardProductStore';
import type { Currency, StandardProduct, StandardQuote } from '@/lib/standardProducts';

type Configuration = { canCreateOrder?: boolean; configured: boolean; model: string; canEdit: boolean; canCreateMaterial: boolean; canCreateProcess?: boolean; canCreateFormat?: boolean; isAdmin: boolean; catalog: QuoteCatalog };
const errorMessage = (error: unknown) => error instanceof Error ? error.message : 'Operațiunea nu a putut fi finalizată.';
class QuoteApiError extends Error { constructor(message: string, readonly usage?: QuoteUsage) { super(message); } }
async function requestApi(body?: unknown) {
  const response = await fetch('/api/quick-quotes', { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${pb.authStore.token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const data = await response.json();
  if (!response.ok) throw new QuoteApiError(data.error || 'Serviciul de cotații nu este disponibil.', restoreQuoteUsage(data.usage));
  return data;
}
function encodeFile(file: File): Promise<{ name: string; data: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader(); reader.onload = () => resolve({ name: file.name, data: String(reader.result).split(',')[1] }); reader.onerror = () => reject(new Error(`Nu pot citi ${file.name}.`)); reader.readAsDataURL(file);
  });
}
function fingerprint(value: unknown) {
  return JSON.stringify(value, (_key, item) => item && typeof item === 'object' && !Array.isArray(item) ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item);
}
type DraftInfo = { name: string; updatedAt: string; signature: string };
function Workspace({ userId }: { userId: string }) {
  const [config, setConfig] = useState<Configuration | null>(null), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(true), [chatOpen, setChatOpen] = useState(true);
  const [draft, setDraft] = useState<QuickDraft>(EMPTY_QUICK_DRAFT), [history, setHistory] = useState<QuoteMessage[]>([]), [ready, setReady] = useState(false);
  const [prompt, setPrompt] = useState(''), [files, setFiles] = useState<File[]>([]), [busy, setBusy] = useState(false), [loading, setLoading] = useState(true);
  const firma = useSetariFirma();
  const [currency, setCurrency] = useState<Currency>('EUR'), [rateLocal, setRate] = useState<number | null>(null), rate = rateLocal ?? (firma?.curs || 4.97), [reviewed, setReviewed] = useState(false);
  const [quoteProducts, setQuoteProducts] = useState<StandardProduct[] | null>(null), [logo, setLogo] = useState(''), [costs, setCosts] = useState({ total: 0, requests: 0, unknown: 0 });
  const [textExport, setTextExport] = useState(false), [exporting, setExporting] = useState(false);
  const [rules, setRules] = useState<QuickQuoteRules>(DEFAULT_QUOTE_RULES), [rulesOpen, setRulesOpen] = useState(false);
  const ruleSync = useQuickQuoteRuleSync(userId, next => { setRules(next); setReviewed(false); });
  const [draftsOpen, setDraftsOpen] = useState(false), [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [draftDialogMode, setDraftDialogMode] = useState<'library' | 'save'>('library'), [activeDraftInfo, setActiveDraftInfo] = useState<DraftInfo | null>(null);
  const [localSavedSignature, setLocalSavedSignature] = useState(''), [localSaveError, setLocalSaveError] = useState(false);
  const [catalogCreation, setCatalogCreation] = useState<QuoteCatalogCreation | null>(null);
  const [materialCreation, setMaterialCreation] = useState<{ itemId: string; row: QuickRow } | null>(null);
  const [previousDraft, setPreviousDraft] = useState<QuickDraft | null>(null);
  const [images, setImages] = useState<QuoteImage[]>([]), [pdfImages, setPdfImages] = useState<Record<string, string[]>>({});
  const [generatingImage, setGeneratingImage] = useState(false);
  const currentSignature = useMemo(() => fingerprint({ draft, history: history.slice(-12), currency, rate, costs, rules, prompt, images }), [draft, history, currency, rate, costs, rules, prompt, images]);
  const imageBlobs = useRef(new Map<string, Blob>());
  const loadImage = useCallback(async (id: string) => imageBlobs.current.get(id) || await getQuoteImage(userId, id), [userId]);
  const endRef = useRef<HTMLDivElement>(null), storageKey = `quick-quotes-draft-v1-${userId}`;
  useEffect(() => {
    let current = true;
    void requestApi().then(data => { if (current) setConfig(data); }).catch(error => { if (current) setError(errorMessage(error)); }).finally(() => { if (current) setLoading(false); });
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
      if (saved?.draft) {
        const snapshot = restoreQuoteSnapshot(saved);
        setDraft(snapshot.draft); setHistory(snapshot.history); setCosts(snapshot.costs); setCurrency(snapshot.currency); setRate(snapshot.rate); setPrompt(snapshot.prompt); setRules(snapshot.rules);
        setImages(snapshot.images || []);
        if (typeof saved.activeDraftId === 'string') {
          const named = readQuoteDraftLibrary(localStorage, userId).find(entry => entry.id === saved.activeDraftId);
          if (named) { setActiveDraftId(named.id); setActiveDraftInfo({ name: named.name, updatedAt: named.updatedAt, signature: fingerprint(named.snapshot) }); }
        }
      }
      const savedRules = localStorage.getItem(quoteRulesKey(userId));
      if (savedRules) setRules(restoreQuoteRules(JSON.parse(savedRules)));
    } catch { /* A broken browser draft must not stop access to the module. */ }
    setReady(true);
    return () => { current = false; };
  }, [storageKey, userId]);
  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem(storageKey, JSON.stringify({ draft, history: history.slice(-12), currency, rate, costs, rules, prompt, activeDraftId, images })); setLocalSavedSignature(currentSignature); setLocalSaveError(false); }
    catch { setLocalSaveError(true); }
  }, [draft, history, currency, rate, costs, rules, prompt, activeDraftId, images, ready, storageKey, currentSignature]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [history, busy]);
  useEffect(() => {
    if (!config) return;
    let current = true;
    void pb.collection('app_settings').getList(1, 1).then(result => { const item = result.items[0]; if (current && item?.logo) setLogo(pb.files.getURL(item, item.logo)); }).catch(() => {});
    return () => { current = false; };
  }, [config]);
  const snapshot: QuoteSnapshot = { draft, history, currency, rate, costs, rules, prompt, images };
  const namedDraftChanged = !!activeDraftInfo && activeDraftInfo.signature !== currentSignature;
  const recordSavedDraft = (saved: SavedQuickDraft) => {
    setActiveDraftId(saved.id); setActiveDraftInfo({ name: saved.name, updatedAt: saved.updatedAt, signature: currentSignature }); setError('');
    setNotice(`Draft salvat: ${saved.name}`);
  };
  const saveCurrentDraft = () => {
    if (!activeDraftId) { setDraftDialogMode('save'); setDraftsOpen(true); return; }
    try {
      const existing = readQuoteDraftLibrary(localStorage, userId).find(entry => entry.id === activeDraftId);
      if (!existing) { setActiveDraftId(null); setActiveDraftInfo(null); setDraftDialogMode('save'); setDraftsOpen(true); return; }
      if (activeDraftInfo && existing.updatedAt !== activeDraftInfo.updatedAt) throw new Error('Draftul a fost modificat în altă filă. Deschide Drafturi și salvează estimarea curentă ca draft nou, pentru a păstra ambele variante.');
      recordSavedDraft(saveQuoteDraft(localStorage, userId, existing.name, snapshot, existing.id));
    } catch (error) { setError(errorMessage(error)); }
  };
  const saveRules = async (next: QuickQuoteRules) => {
    await ruleSync.save(next);
    setNotice('Regulile au fost salvate în cont. Se vor aplica la următoarea analiză sau reanalizare.');
  };
  const openSavedDraft = (saved: SavedQuickDraft) => {
    const next = restoreQuoteSnapshot(saved.snapshot);
    const nextRules = ruleSync.followUserId ? rules : restoreSavedQuoteSelections(rules, next.rules);
    localStorage.setItem(quoteRulesKey(userId), JSON.stringify(nextRules));
    setDraft(next.draft); setHistory(next.history); setCurrency(next.currency); setRate(next.rate); setCosts(next.costs); setRules(nextRules); setPrompt(next.prompt);
    setImages(next.images || []);
    setActiveDraftId(saved.id); setFiles([]); setPreviousDraft(null); setReviewed(false); setError(''); setNotice('Draftul a fost deschis. Reatașează fișierele dacă sunt necesare.');
    setActiveDraftInfo({ name: saved.name, updatedAt: saved.updatedAt, signature: fingerprint(saved.snapshot) });
  };
  const changeDraft = (next: QuickDraft) => { setDraft(next); setReviewed(false); };
  const generateImage = async (options: QuoteImageRequest, context: QuickDraft = draft) => {
    if (busy || !config?.canEdit || !config.configured || images.length >= MAX_QUOTE_IMAGES) throw new Error('Generarea nu este disponibilă acum.');
    setBusy(true); setGeneratingImage(true); setError(''); setNotice('');
    let received = false;
    const record = (text: string, usage: QuoteUsage | undefined, imageId?: string) => {
      setHistory(current => [...current, { role: 'user', text: options.prompt } as QuoteMessage, { role: 'assistant', text, imageId, usage, costUnavailable: usage?.estimatedUsd == null } as QuoteMessage].slice(-12));
      setCosts(current => ({ total: current.total + (usage?.estimatedUsd ?? 0), requests: current.requests + 1, unknown: current.unknown + (usage?.estimatedUsd == null ? 1 : 0) }));
    };
    try {
      let references: { name: string; data: string }[] = [];
      if (options.referenceId) { const blob = await loadImage(options.referenceId); if (!blob) throw new Error('Imaginea de referință nu mai este disponibilă în acest browser.'); references = [await imageReference(blob)]; }
      else if (options.useAttachments) references = await Promise.all(files.filter(file => file.type.startsWith('image/')).map(encodeFile));
      let result;
      try { result = await requestApi({ action: 'generate-image', prompt: options.prompt, quality: options.quality, size: options.size, draft: context, history: history.slice(-6), files: references }); }
      catch (error) { record('Imaginea nu a putut fi generată. ' + errorMessage(error), error instanceof QuoteApiError ? error.usage : undefined); throw error; }
      received = true;
      const id = crypto.randomUUID(), usage = restoreQuoteUsage(result.usage);
      // Record the paid response before browser decoding/storage can fail.
      record('Am generat imaginea mai jos. Poți descărca rezultatul sau îl poți selecta pentru oferta PDF.', usage, id);
      const blob = await (await fetch(result.image)).blob();
      imageBlobs.current.set(id, blob);
      let saved = true;
      try { await putQuoteImage(userId, id, blob); } catch { saved = false; }
      setImages(current => [...current, { id, createdAt: new Date().toISOString(), prompt: options.prompt, quality: options.quality, size: options.size, productId: context.items[0]?.id || null, includePdf: false, usage }]);
      setNotice(saved ? 'Imaginea a fost păstrată în acest browser. O poți selecta pentru PDF din „Imagini salvate”.' : 'Imaginea este disponibilă doar în sesiunea curentă. Browserul nu a putut s-o salveze: descarc-o înainte să închizi pagina.');
    } catch (error) { setError((received ? 'Răspunsul a fost primit; nu relansa automat generarea. ' : '') + errorMessage(error)); throw error; }
    finally { setBusy(false); setGeneratingImage(false); }
  };
  const generatePlannedImage = async (plan: QuoteChatImageRequest, context: QuickDraft) => {
    const attached = files.some(file => file.type.startsWith('image/'));
    const reference = plan.edit && !attached ? plan.referenceIndex === undefined ? images.at(-1) : images[plan.referenceIndex] : undefined;
    if (plan.edit && !attached && !reference) throw new Error('Imaginea de modificat nu este disponibilă. Atașează o referință sau alege una din imaginile salvate.');
    await generateImage({ prompt: plan.prompt, size: plan.size, quality: plan.quality, useAttachments: attached, referenceId: reference?.id }, context);
  };
  const addAttachments = (incoming: File[]) => {
    if (busy || !config?.canEdit || !config.configured) return;
    try { setFiles(appendQuoteAttachments(files, incoming)); setError(''); }
    catch (error) { setError(errorMessage(error)); }
  };
  const analyzeSnapshot = async (question: string, snapshot: QuickDraft, selectedFiles: File[], mode: 'chat' | 'review' | 'quantity' = 'chat', target?: { itemId: string; rowId: string }) => {
    const attachments = await Promise.all(selectedFiles.map(encodeFile));
    const record = (text: string, rawUsage: unknown, rawSources?: unknown) => {
      const usage = restoreQuoteUsage(rawUsage);
      setHistory(current => [...current, { role: 'user', text: question + (selectedFiles.length ? `\nAtașamente: ${selectedFiles.map(file => file.name).join(', ')}` : '') } as QuoteMessage, { role: 'assistant', text, usage, sources: restoreQuoteSources(rawSources), costUnavailable: (usage?.estimatedUsd == null || usage.partial) } as QuoteMessage].slice(-12));
      setCosts(current => ({ total: current.total + (usage?.estimatedUsd ?? 0), requests: current.requests + 1, unknown: current.unknown + ((usage?.estimatedUsd == null || usage.partial) ? 1 : 0) }));
      setChatOpen(true);
    };
    let result;
    try { result = await requestApi({ action: 'analyze', mode, target, rules, prompt: question, history: history.slice(-8), draft: snapshot, files: attachments }); }
    catch (error) { record('Analiza nu a fost finalizată. ' + errorMessage(error), error instanceof QuoteApiError ? error.usage : undefined); throw error; }
    setPreviousDraft(snapshot); changeDraft(result.draft);
    record([result.reply, result.imageWarning].filter(Boolean).join('\n\n'), result.usage, result.sources);
    setConfig(current => current ? { ...current, catalog: rules.ignoreWarehouse ? { ...current.catalog, processes: result.catalog.processes, processCurrency: result.catalog.processCurrency } : result.catalog } : current);
    return { draft: result.draft as QuickDraft, imageRequest: result.imageRequest as QuoteChatImageRequest | undefined };
  };
  const send = async (review = false) => {
    if ((!review && !prompt.trim() && !files.length) || busy || !config?.canEdit || !config.configured) return;
    setBusy(true); setError(''); setNotice('');
    const question = review ? 'Reanalizează lista curentă și descrierea. Respectă materialele eliminate și modificările mele, completează consumurile care se pot calcula și prezintă concluziile, ipotezele și ce mai lipsește.' + (prompt.trim() ? ` Observații noi: ${prompt.trim()}` : '') : prompt.trim() || 'Analizează fișierele atașate pentru o estimare de materiale și procese. Cere-mi informațiile care lipsesc înainte de oferta finală.';
    try {
      if (!review && isQuoteImageFollowup(question)) {
        if (images.length) {
          const numbered = question.match(/(?:imaginea|schema|randarea)\s*(\d+)/i), image = numbered ? images[Number(numbered[1]) - 1] : images.at(-1);
          if (!image) throw new Error('Imaginea indicată nu există în această cotație.');
          if (!await loadImage(image.id)) throw new Error('Imaginea a fost generată, dar fișierul nu mai este disponibil în acest browser. Folosește copia descărcată sau solicită explicit o nouă generare.');
          setHistory(current => [...current, { role: 'user', text: question } as QuoteMessage, { role: 'assistant', text: 'Imaginea generată anterior este mai jos. Am afișat-o din nou, fără un nou cost de generare.', imageId: image.id } as QuoteMessage].slice(-12));
          setPrompt(''); return;
        }
        if (pendingQuoteImagePromise(history)) {
          const pending = resolveQuoteChatImageRequest(null, question, '', { customRules: rules.custom, history });
          if (pending) { await generatePlannedImage(pending, draft); setPrompt(''); setFiles([]); return; }
        }
      }
      const imageIntent = !review ? chatQuoteImageIntent(question, images.length > 0) : null;
      if (imageIntent) {
        if (images.length >= MAX_QUOTE_IMAGES) throw new Error('Ai 12 imagini în cotație. Elimină una înainte de a genera alta.');
        if (question.length > 8000) throw new Error('Pentru generarea imaginii, scurtează cererea la maximum 8.000 de caractere.');
        const attachedImages = files.some(file => file.type.startsWith('image/'));
        const reference = imageIntent.edit && !attachedImages ? imageIntent.referenceIndex !== undefined ? images[imageIntent.referenceIndex] : images.at(-1) : undefined;
        if (imageIntent.edit && !attachedImages && !reference) throw new Error('Imaginea indicată nu există în această cotație. Alege una din imaginile salvate.');
        if (!imageIntent.estimate && files.some(file => !file.type.startsWith('image/'))) throw new Error('Pentru o randare din documente, analizează întâi documentul în estimator sau atașează o imagine de referință.');
        const analysis = imageIntent.estimate ? await analyzeSnapshot(question, draft, files, 'chat') : undefined;
        const context = analysis?.draft || draft;
        const imageSettings = reference ? chatQuoteImageIntent(question, true, reference)! : imageIntent;
        await generateImage({ prompt: analysis?.imageRequest?.prompt || question, size: imageSettings.size, quality: imageSettings.quality, useAttachments: attachedImages, referenceId: reference?.id }, context);
        setPrompt(''); setFiles([]); return;
      }
      const analysis = await analyzeSnapshot(question, draft, files, review ? 'review' : 'chat');
      if (!review && analysis.imageRequest) await generatePlannedImage(analysis.imageRequest, analysis.draft);
      setPrompt(''); setFiles([]);
      if (!analysis.imageRequest) setNotice(review ? 'Lista a fost reanalizată. Concluziile sunt în conversație; verifică eventualele completări din tabele.' : 'Estimarea a fost completată. Verifică ipotezele, cantitățile și prețurile înainte de ofertare.');
    } catch (error) { setError(errorMessage(error)); }
    finally { setBusy(false); }
  };
  const createMaterial = async (itemId: string, row: QuickRow) => {
    if (!config?.canCreateMaterial || busy) return;
    setMaterialCreation({ itemId, row });
  };
  const materialSaved = async (result: MaterialCreationResult) => {
    if (!materialCreation || !config) return;
    const { itemId, row } = materialCreation;
    const catalog = { ...config.catalog, materials: [...config.catalog.materials.filter(material => material.id !== result.material.id), result.material].sort((a, b) => a.nume.localeCompare(b.nume, 'ro')), formats: [...config.catalog.formats.filter(format => !result.formats.some(created => created.id === format.id)), ...result.formats] };
    setConfig(current => current ? { ...current, catalog } : current);
    const selectedFormat = result.formats.length === 1 ? result.formats[0].id : null;
    const unit = selectedFormat ? 'buc' : result.material.unitate_masura || 'buc';
    const sameBasis = !selectedFormat && unit === row.unit;
    const linked = { ...rowFromCatalog({ ...row, catalogId: result.material.id, formatId: selectedFormat, formatProposal: undefined, layout: null, quantity: sameBasis ? row.quantity : null, estimateMargin: sameBasis ? row.estimateMargin : undefined }, catalog), manualFields: [...new Set([...(row.manualFields || []).filter(field => sameBasis || field !== 'quantity' && field !== 'layout'), 'source' as const])] };
    const snapshot = { ...draft, items: draft.items.map(item => item.id === itemId ? { ...item, rows: item.rows.map(current => current.id === row.id ? linked : current) } : item) };
    changeDraft(snapshot); setMaterialCreation(null); setBusy(true); setError('');
    try {
      if (linked.quantity === null && config.configured) {
        setNotice('Materialul a fost creat. Se estimează cantitatea necesară pentru această lucrare…');
        await analyzeSnapshot(`Am confirmat și creat materialul „${linked.name}” în Magazie. Completează cantitatea necesară în ${linked.unit} pentru rândul indicat, pe baza descrierii și lotului. Dacă lipsesc date, explică ce trebuie să completez.`, snapshot, [], 'quantity', { itemId, rowId: row.id });
        setNotice('Materialul a fost creat. Cantitatea a fost analizată; vezi consumul și eventualele întrebări din conversație.');
      } else setNotice('Materialul a fost creat în Magazie; consumul existent a fost păstrat. Poți folosi „Reanalizează lista” pentru verificare.');
    } catch (error) { setError('Materialul este deja creat și păstrat în listă. Completarea automată nu a reușit; folosește „Reanalizează lista”. ' + errorMessage(error)); }
    finally { setBusy(false); }
  };
  const createCatalogEntry = async (values: QuoteCatalogCreationValues) => {
    if (!catalogCreation || !config) return;
    setBusy(true); setError('');
    try {
      const { kind, itemId, row } = catalogCreation;
      const result = await requestApi({ action: kind === 'process' ? 'create-process' : 'create-format', ...values, materialId: kind === 'format' ? row.catalogId : undefined });
      const catalog: QuoteCatalog = kind === 'process' ? { ...config.catalog, processes: [...config.catalog.processes.filter(item => item.id !== result.process.id), result.process] } : { ...config.catalog, formats: [...config.catalog.formats.filter(item => item.id !== result.format.id), result.format] };
      setConfig(current => current ? { ...current, catalog } : current);
      setDraft(current => ({ ...current, items: current.items.map(item => item.id !== itemId ? item : { ...item, rows: item.rows.map(existing => {
        if (existing.id !== row.id) return existing;
        const linked = rowFromCatalog({ ...existing, catalogId: kind === 'process' ? result.process.id : existing.catalogId, formatId: kind === 'format' ? result.format.id : null, layout: null, estimateMargin: undefined, formatProposal: kind === 'format' ? undefined : existing.formatProposal, quantity: kind === 'format' || existing.unit !== result.process.um ? null : existing.quantity }, catalog);
        return { ...linked, manualFields: [...new Set([...(existing.manualFields || []).filter(field => kind !== 'format' || field !== 'quantity' && field !== 'layout'), 'source' as const])] };
      }) }) }));
      setReviewed(false); setNotice(kind === 'process' ? 'Procesul a fost creat și legat de estimare.' : 'Formatul a fost creat și selectat. Reanalizează consumul sau completează numărul de formate.');
    } finally { setBusy(false); }
  };
  const prepareQuote = async () => {
    setExporting(true);
    try {
      if (!reviewed) throw new Error('Confirmă verificarea estimării.'); if (!Number.isFinite(rate) || rate <= 0) throw new Error('Completează cursul EUR/RON.');
      const selected: Record<string, string[]> = {};
      for (const image of images.filter(image => image.includePdf && draft.items.some(item => item.id === image.productId))) {
        if ((selected[image.productId!]?.length || 0) >= 3) throw new Error('Oferta permite maximum 3 imagini per produs. Debifează imaginile suplimentare.');
        const blob = await loadImage(image.id); if (!blob) throw new Error('O imagine selectată pentru PDF nu este disponibilă în acest browser. Debifeaz-o sau recupereaz-o înainte de export.');
        (selected[image.productId!] ||= []).push(await blobDataUrl(blob));
      }
      setPdfImages(selected); setQuoteProducts(quickQuoteExportProducts(draft, config!.catalog, currency, rate)); setError('');
    }
    catch (error) { setError(errorMessage(error)); }
    finally { setExporting(false); }
  };
  const exportQuote = async (quote: StandardQuote, id: string) => {
    // Existing quote storage preserves the final PDF; incomplete estimates never reach this dialog.
    const blob = await generateStandardQuote(quote);
    // The PDF embeds its pictures. Keep large data URLs out of the existing PB
    // JSON field, whose configured size must not require a schema migration.
    const historyQuote = { ...quote, lines: quote.lines.map(line => ({ ...line, images: line.images.filter(url => !url.startsWith('data:image/')) })) };
    await persistStandardQuote(historyQuote, blob, id); downloadQuoteBlob(blob, quote.reference); setNotice('Oferta PDF a fost salvată în istoricul ofertelor.');
  };
  const draftSaveLabel = !ready ? 'Se încarcă…' : localSaveError ? 'Salvarea automată locală a eșuat' : localSavedSignature !== currentSignature ? 'Se păstrează local…' : namedDraftChanged ? 'Modificat · sesiune păstrată local' : activeDraftId ? 'Salvat local' : 'Sesiune locală · fără draft cu nume';
  const incomplete = !draft.items.length || draft.items.some(item => quickItemErrors(item).length > 0 || !(rate > 0) || quickItemTotal(item, currency, rate, draft.pricing).incomplete);
  return <div className="flex h-dvh overflow-hidden bg-slate-50 text-slate-900"><Sidebar onToggle={setSidebarOpen} /><main className={`flex min-w-0 flex-1 flex-col transition-[margin] duration-200 ${sidebarOpen ? 'lg:ml-64' : ''}`}>
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6"><div><div className="flex items-center gap-2"><Sparkles size={19} className="text-indigo-600" /><h1 className="text-lg font-bold">Încadrări și cotații rapide</h1></div><div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]"><p className="max-w-[260px] truncate font-semibold text-slate-600" title={activeDraftInfo?.name}>{activeDraftInfo?.name || 'Estimare nouă'}</p><span role="status" aria-label="Stare salvare cotație" title={activeDraftInfo ? `Draft salvat: ${new Date(activeDraftInfo.updatedAt).toLocaleString('ro-RO')}. Modificările din sesiune actualizează draftul cu nume doar când apeși Salvează.` : 'Sesiunea este păstrată automat local. Apasă Salvează pentru a crea un draft cu nume.'} className={localSaveError ? 'font-semibold text-rose-700' : namedDraftChanged ? 'text-amber-700' : 'text-slate-400'}>{draftSaveLabel}</span></div></div><div className="flex flex-wrap gap-2"><button type="button" onClick={() => setChatOpen(current => !current)} className="rounded-lg border p-2 text-slate-500" aria-label={chatOpen ? 'Ascunde conversația' : 'Arată conversația'}>{chatOpen ? <PanelLeftClose size={17} /> : <PanelLeftOpen size={17} />}</button><button type="button" disabled={busy || !ready || !config?.canEdit} onClick={saveCurrentDraft} className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40"><Save size={14} />Salvează</button><button type="button" disabled={busy || !ready || !config?.canEdit} onClick={() => { setDraftDialogMode('library'); setDraftsOpen(true); }} className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold text-indigo-700 disabled:opacity-40"><FolderOpen size={14} />Drafturi</button><Link className="rounded-lg border px-3 py-2 text-xs text-slate-600" href="/produse-standard?tab=offers">Istoric oferte</Link>{config?.isAdmin && <Link href="/admin/cotatii-rapide" className="rounded-lg border p-2 text-slate-500" aria-label="Configurare AI"><Settings size={17} /></Link>}<button type="button" disabled={busy || !config?.canEdit} className="inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-xs text-slate-600 disabled:opacity-40" onClick={() => { if (confirm('Începi o cotație nouă? Salvează mai întâi modificările curente dacă vrei să le păstrezi. Drafturile salvate cu nume rămân disponibile.')) { changeDraft(EMPTY_QUICK_DRAFT); setHistory([]); setFiles([]); setPrompt(''); setPreviousDraft(null); setError(''); setNotice(''); setCosts({ total: 0, requests: 0, unknown: 0 }); setImages([]); imageBlobs.current.clear(); setActiveDraftId(null); setActiveDraftInfo(null); } }}><RotateCcw size={13} />Cotație nouă</button></div></header>
    {loading ? <div className="flex flex-1 items-center justify-center gap-2 text-sm text-slate-500"><LoaderCircle size={18} className="animate-spin" />Se încarcă nomenclatoarele…</div> : <>
      {error && <p role="alert" className="mx-4 mt-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
      {notice && <p role="status" className="mx-4 mt-3 rounded-lg border border-indigo-100 bg-indigo-50 px-4 py-2 text-xs text-indigo-800">{notice}</p>}
      {config && !config.configured && <div className="mx-4 mt-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">AI-ul nu este încă activat. Administratorul trebuie să configureze cheia API pe server și să activeze creditele firmei. Poți testa manual estimatorul și exportul PDF.{config.isAdmin && <Link href="/admin/cotatii-rapide" className="ml-2 font-bold underline">Instrucțiuni de activare</Link>}</div>}
      {config && <div className={`grid min-h-0 grid-cols-1 flex-1 ${chatOpen ? 'lg:grid-cols-[minmax(280px,0.4fr)_minmax(0,1fr)]' : 'grid-cols-1'} overflow-y-auto lg:overflow-hidden`}>
        {chatOpen && <section className="flex min-h-[420px] flex-col border-b border-slate-200 bg-white lg:min-h-0 lg:border-b-0 lg:border-r" aria-label="Conversație pentru cotație"><div className="border-b px-5 py-3 text-xs font-semibold text-slate-500"><div className="flex items-center justify-between gap-2"><span>Asistent de ofertare</span><button type="button" disabled={busy || !ready || !ruleSync.loaded || !config.canEdit} aria-label="Reguli" onClick={() => setRulesOpen(true)} className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold text-indigo-700 disabled:opacity-40"><SlidersHorizontal size={13} />Reguli{activeQuoteRules(rules) > 0 && <span className="rounded bg-indigo-50 px-1.5 text-[10px]">{activeQuoteRules(rules)}</span>}</button></div>{costs.requests > 0 && <p className="mt-1 font-normal text-slate-500" title="Total estimat pentru această cotație, păstrat în browser. Nu reprezintă soldul organizației.">Total cotație ≈ {usdCost(costs.total)} · {costs.requests} cereri{costs.unknown > 0 ? ` · ${costs.unknown} cu cost necunoscut` : ''}</p>}</div><div className="max-h-[55dvh] min-h-0 flex-1 space-y-4 overflow-y-auto p-4 lg:max-h-none">
          {!history.length && <div className="px-2 py-5"><p className="text-base font-semibold">Ce pregătim pentru client?</p><p className="mt-2 text-sm leading-relaxed text-slate-500">Lipește emailul sau descrie produsul. Poți lipi și imagini cu Ctrl+V ori atașa fișiere.</p><button type="button" disabled={!config.canEdit} onClick={() => setPrompt('Am nevoie de o ofertă pentru 50 de panouri Forex de 5 mm, 700 × 1000 mm, cu print UV și debitare. Verifică materialele și procesele existente și spune-mi ce informații lipsesc.')} className="mt-5 rounded-xl border border-indigo-100 bg-indigo-50/60 p-4 text-left text-xs leading-relaxed text-indigo-800">Exemplu: 50 de panouri Forex de 5 mm, 700 × 1000 mm, print UV și debitare.</button></div>}
          {history.map((entry, index) => <article key={index} className={`max-w-[95%] whitespace-pre-wrap break-words rounded-xl px-4 py-3 text-sm leading-relaxed ${entry.role === 'user' ? 'ml-auto bg-indigo-600 text-white' : 'border border-slate-100 bg-slate-50 text-slate-700'}`}><p className={`mb-1 text-[10px] font-bold uppercase tracking-wide ${entry.role === 'user' ? 'text-indigo-200' : 'text-slate-400'}`}>{entry.role === 'user' ? 'Tu' : 'Asistent'}</p>{entry.text}{entry.imageId && images.some(image => image.id === entry.imageId) && <div className="mt-2"><QuoteImagePreview id={entry.imageId} load={loadImage} /></div>}{entry.sources && entry.sources.length > 0 && <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px]">{entry.sources.map(source => <a key={source.url} href={source.url} target="_blank" rel="noopener noreferrer" className="text-sky-700 underline">{source.title}</a>)}</div>}{entry.role === 'assistant' && (entry.usage || entry.costUnavailable) && <p className="mt-3 border-t border-slate-200 pt-2 text-[10px] leading-relaxed text-slate-500" title={entry.usage ? `${entry.usage.model} · ${entry.usage.inputTokens} tokeni intrare (${entry.usage.cachedTokens} cache), ${entry.usage.webSearchCalls || 0} căutări web, ${entry.usage.outputTokens} ieșire · tarife ${entry.usage.pricingDate}` : undefined}>{entry.usage?.estimatedUsd != null ? `Cost ${entry.usage.partial ? "parțial raportat (cel puțin)" : "estimat cerere"}: ${usdCost(entry.usage.estimatedUsd)}` : 'Cost indisponibil — verifică API Platform.'}</p>}</article>)}
          {ruleSync.syncError && <p role="alert" className="text-xs text-amber-700">Sincronizare reguli: {ruleSync.syncError}</p>}<QuickQuoteImages images={images} draft={draft} load={loadImage} onChange={next => { setImages(next); setReviewed(false); }} onGenerate={generateImage} busy={busy} canGenerate={config.canEdit && config.configured} attachmentCount={files.filter(file => file.type.startsWith('image/')).length} initialPrompt={prompt} />{busy && <p className="flex items-center gap-2 text-xs text-slate-500"><LoaderCircle size={14} className="animate-spin" />{generatingImage ? 'Se generează imaginea…' : 'Se verifică materialele și cerințele…'}</p>}<div ref={endRef} /></div>
          <form className="border-t p-3" onPaste={event => {
            if (busy || !config.canEdit || !config.configured) return;
            const images = quoteClipboardImages(event.clipboardData);
            if (!images.length) return;
            if (!event.clipboardData.getData('text/plain')) event.preventDefault();
            addAttachments(images);
          }} onSubmit={event => { event.preventDefault(); void send(); }}><fieldset disabled={busy || !config.canEdit || !config.configured}><textarea aria-label="Cerere de cotație" placeholder="Scrie cererea, lipește emailul sau o imagine (Ctrl+V)…" rows={4} maxLength={16000} className="w-full resize-y rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-400 disabled:bg-slate-50" value={prompt} onChange={event => setPrompt(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); void send(); } }} /><QuickQuoteAttachmentPreview files={files} onRemove={index => setFiles(current => current.filter((_, i) => i !== index))} /><div className="flex items-center justify-between"><label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border px-3 py-2 text-xs text-slate-600"><Paperclip size={14} />Atașează<input type="file" multiple accept={Object.keys(QUICK_FILE_TYPES).map(extension => `.${extension}`).join(',')} className="sr-only" onChange={event => {
            const incoming = Array.from(event.target.files || []); event.target.value = ''; addAttachments(incoming);
          }} /></label><button disabled={!prompt.trim() && !files.length} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-40"><Send size={14} />Analizează</button></div></fieldset><p className="mt-3 text-[10px] leading-relaxed text-slate-400">Ctrl + Enter pentru trimitere. Cererea, atașamentele și nomenclatoarele necesare sunt trimise către OpenAI. Costurile afișate sunt estimări; facturarea exactă se verifică în API Platform.</p></form>
        </section>}
        <section className="flex min-h-0 flex-col" aria-label="Estimare materiale"><div className="flex flex-wrap items-center justify-between gap-2 border-b bg-white px-5 py-3"><div><h2 className="text-sm font-bold">Estimare materiale și procese</h2><p className="mt-0.5 text-[11px] text-slate-500">Consumuri pentru lotul întreg · costuri interne</p></div>{previousDraft && <button type="button" disabled={busy} onClick={() => { changeDraft(previousDraft); setPreviousDraft(null); setNotice('Estimarea anterioară a fost restaurată.'); }} className="text-xs font-semibold text-indigo-600">Revino înainte de ultima analiză</button>}</div>
          <fieldset disabled={busy || !config.canEdit} className="min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5"><div className="flex flex-wrap items-center gap-3 rounded-xl border bg-white p-3"><label className="text-xs font-semibold">Monedă<select value={currency} onChange={event => { setCurrency(event.target.value as Currency); setReviewed(false); }} className="ml-2 rounded-md border px-2 py-1 text-sm"><option>EUR</option><option>RON</option></select></label><label className="text-xs font-semibold">Curs EUR/RON<input type="number" min="0.0001" step="any" value={Number.isFinite(rate) ? rate : ''} onChange={event => { setRate(event.target.valueAsNumber); setReviewed(false); }} className="ml-2 w-24 rounded-md border px-2 py-1 text-sm" /></label><QuickQuoteBnrRate onRate={value => { setRate(value); setReviewed(false); }} /></div><QuickQuotePricingEditor userId={userId} client={draft.client} value={draft.pricing} onChange={pricing => changeDraft({ ...draft, pricing })} /><QuickQuoteEstimate onReanalyze={() => void send(true)} canReanalyze={config.canEdit && config.configured && !busy} draft={draft} onChange={changeDraft} catalog={config.catalog} currency={currency} rate={rate} canCreate={config.canCreateMaterial} canCreateProcess={config.canCreateProcess ?? config.isAdmin} canCreateFormat={config.canCreateFormat ?? config.canCreateMaterial} onCatalogCreate={(kind, itemId, row) => setCatalogCreation({ kind, itemId, row })} onCreateMaterial={createMaterial} />
            {draft.assumptions.length > 0 && <section className="rounded-xl border border-amber-200 bg-amber-50 p-4"><h3 className="text-xs font-bold text-amber-900">Ipoteze și informații de verificat</h3><ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-relaxed text-amber-900">{draft.assumptions.map((value, index) => <li key={index}>{value}</li>)}</ul></section>}
          </fieldset><div className="space-y-3 border-t bg-white px-5 py-4"><label className="flex items-start gap-2 text-xs leading-relaxed text-slate-600"><input type="checkbox" checked={reviewed} disabled={busy || incomplete || !config.canEdit} onChange={event => setReviewed(event.target.checked)} className="mt-0.5" />Am verificat materialele, încadrarea, consumurile, prețurile și ipotezele.</label><div className="flex flex-wrap items-center justify-between gap-2"><p className="max-w-xs text-[10px] text-slate-400">Draftul se păstrează în acest browser, separat pentru fiecare utilizator. Atașamentele nu sunt păstrate în draft.</p><QuickQuoteActions busy={busy || exporting} hasItems={draft.items.length > 0} canEdit={config.canEdit} canCreateOrder={!!config.canCreateOrder} canPdf={!incomplete && reviewed}
              onOrder={() => { try { const transfer = prepareQuoteOrder(applyQuotePricePolicy(draft, rules), userId, rate, config.catalog); storeQuoteOrder(sessionStorage, transfer); window.location.assign(`/comenzi/noua?quoteTransfer=${transfer.id}`); } catch (error) { setError(errorMessage(error)); } }}
              onPdf={() => { void prepareQuote(); }} onText={() => setTextExport(true)} onExcel={() => { void (async () => { setExporting(true); setError(''); try { await downloadQuickQuoteExcel(draft, config.catalog, currency, rate); } catch (error) { setError(errorMessage(error)); } finally { setExporting(false); } })(); }} /></div></div>
        </section>
      </div>}
    </>}
  </main>{materialCreation && config?.canCreateMaterial && <AddMaterialToMagazieModal open initialNume={materialCreation.row.name} initialUnit={materialCreation.row.unit} initialPrice={materialCreation.row.priceSource === 'manual' ? materialCreation.row.price : null} initialCurrency={materialCreation.row.currency} initialFormat={materialCreation.row.formatProposal} onClose={() => setMaterialCreation(null)} onSaved={materialSaved} />}{catalogCreation && config && <QuickQuoteCatalogDialog creation={catalogCreation} catalog={config.catalog} onSave={createCatalogEntry} onClose={() => setCatalogCreation(null)} />}{rulesOpen && <QuickQuoteRulesDialog userId={userId} followUserId={ruleSync.followUserId} onFollow={id => ruleSync.save(rules, id)} rules={rules} onSave={saveRules} onClose={() => setRulesOpen(false)} />}{draftsOpen && <QuickQuoteDraftsDialog key={draftDialogMode} mode={draftDialogMode} userId={userId} snapshot={snapshot} activeId={activeDraftId} onSaved={recordSavedDraft} onRenamed={saved => { if (saved.id === activeDraftId) setActiveDraftInfo(current => current ? { ...current, name: saved.name, updatedAt: saved.updatedAt } : current); }} onLoad={openSavedDraft} onDelete={id => { if (activeDraftId === id) { setActiveDraftId(null); setActiveDraftInfo(null); } }} onClose={() => setDraftsOpen(false)} />}{textExport && config && <QuickQuoteTextExport draft={draft} catalog={config.catalog} onClose={() => setTextExport(false)} />}{quoteProducts && <StandardQuoteComposer products={quoteProducts} initialProduct={null} initialProducts={quoteProducts} initialClient={draft.client} initialNotes={[draft.description || '', Object.keys(pdfImages).length ? 'Imaginile sunt randări conceptuale generate cu AI.' : ''].filter(Boolean).join('\n\n')} lockQuantities clientNames={[]} logo={logo} imageUrls={product => pdfImages[product.id] || []} userId={userId} onClose={() => setQuoteProducts(null)} onExport={exportQuote} />}</div>;
}
export default function QuickQuotesPage() {
  const { user, isLoading } = useAuth();
  if (isLoading) return <div className="p-8 text-sm text-slate-500">Se verifică sesiunea…</div>;
  if (!user?.id) return <div className="p-8 text-sm">Autentifică-te pentru a folosi cotațiile rapide.</div>;
  return <Workspace key={user.id} userId={user.id} />;
}
