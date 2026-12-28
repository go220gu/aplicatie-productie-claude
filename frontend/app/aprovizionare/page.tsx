"use client";
import { adresaComanda, esteCerere, STARI_CERERE, stareCerere } from '@/lib/comercial';
import type { AprovMaterial } from '@/lib/aprovizionareFormatPrice';
import dynamic from 'next/dynamic';
import { useAppFeature } from '@/context/AppFeaturesProvider';
const OrderedMaterialsDialog = dynamic(() => import('@/components/OrderedMaterialsDialog'), { ssr: false });
import useSaveAction from '@/hooks/useSaveAction';
import useUnsavedChanges from '@/hooks/useUnsavedChanges';
import SaveFeedback from '@/components/ui/SaveFeedback';
import { allowAppNavigation } from '@/lib/saveFeedback';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useAprovizionareDraft } from '@/hooks/useAprovizionareDraft';
import AprovizionareDraftStatus from '@/components/AprovizionareDraftStatus';
import { appendProcurementImport } from '@/lib/procurementImport';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import pb from '@/lib/pocketbase';
import {
  fingerprintNecesar,
  formatNecesarModificat,
  formatNecesarModificatFull,
  getEffectiveSeenMap,
  hasUnseenNecesarChanges,
  loadSeenFingerprints,
  markNecesarSeen,
  parseNecesarAprovizionareMeta,
  persistNecesarAprovizionare,
  type NecesarAprovizionareMeta,
} from '@/lib/aprovizionareChanges';
import { useAuth } from '@/context/AuthProvider';
import Sidebar from '@/components/Sidebar';
import { usePermissions } from '@/hooks/usePermissions';
import OrderContextMenu from '@/components/OrderContextMenu';
import {
  parseAprovizionareExtra,
  saveAprovizionareExtra,
  getAprovScreenshots,
  type AprovizionareExtra,
  type AprovMoneda,
} from '@/lib/aprovizionareExtras';
import {
  buildFormatOptionsForAprov,
  fillAprovPricesFromDb,
} from '@/lib/aprovizionareFormatPrice';
import AprovizionareScreenshotPaste from '@/components/AprovizionareScreenshotPaste';
import AprovMonedaToggle from '@/components/AprovMonedaToggle';
import ProcurementOrderNotes from '@/components/ProcurementOrderNotes';
import ProcurementTutorial from '@/components/ProcurementTutorial';
import {
  TableAprovizionare,
  normalizeNecesarAprovizionare,
  type AprovRow,
} from '@/app/comenzi/[id]/estimari/TabAprovizionare';
import { exportAprovizionarePdf } from '@/lib/aprovizionarePdf';
import FurnizoriManageModal, { loadFurnizoriOptions } from '@/components/FurnizoriManageModal';
import {
  Package,
  Search,
  ChevronDown,
  Calendar,
  Layers,
  Save,
  Download,
  Bell,
  Clock,
  Banknote,
  Truck,
} from 'lucide-react';

type ComandaAprov = {
  id: string;
  ibee_id: string; numar?: string; status?: string; cerere_ref?: string; expand?: { cerere_ref?: { numar?: string; stare?: string } };
  client: string;
  titlu: string;
  termen_limita: string;
  status_flux?: Record<string, string>;
  necesar_aprovizionare?: unknown;
  necesar_aprovizionare_meta?: NecesarAprovizionareMeta | null;
  aprovizionare_extra?: AprovizionareExtra;
};

const APROV_LED_VALUES = ['oprit', 'in_curs', 'terminat'] as const;
const APROV_LED_STORAGE_KEY = 'aprovizionare_led_filter';
const APROV_ONLY_UNSEEN_KEY = 'aprovizionare_only_unseen_v1';

function loadOnlyUnseenFilter(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(APROV_ONLY_UNSEEN_KEY) === '1';
  } catch {
    return false;
  }
}

function AprovModificatInfo({ meta, className = '' }: { meta: unknown; className?: string }) {
  const label = formatNecesarModificat(meta);
  const title = formatNecesarModificatFull(meta);
  if (!label) return null;
  return (
    <span data-ui-type="procurementMeta"
      className={`inline-flex items-center gap-1 text-[11px] text-slate-500 shrink-0 ${className}`}
      title={title || label}
    >
      <Clock className="w-3.5 h-3.5 shrink-0" />
      <span className="truncate max-w-[180px] md:max-w-none">{label}</span>
    </span>
  );
}

function loadLedFilter(): Record<string, boolean> {
  if (typeof window === 'undefined') return { oprit: true, in_curs: true, terminat: true };
  try {
    const raw = localStorage.getItem(APROV_LED_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, boolean>;
      if (parsed && typeof parsed.oprit === 'boolean' && typeof parsed.in_curs === 'boolean' && typeof parsed.terminat === 'boolean') {
        return parsed;
      }
    }
  } catch {}
  return { oprit: true, in_curs: true, terminat: true };
}
function hasAprovizionareActive(flux?: Record<string, string>): boolean {
  const v = flux?.aprovizionare;
  return !!v && APROV_LED_VALUES.some(value => value === v);
}


function AprovOrderExpand({ open, children }: { open: boolean; children: React.ReactNode }) {
  const [expanded, setExpanded] = useState(open);
  const visible = open && expanded;
  useEffect(() => {
    if (open) {
      const frame = requestAnimationFrame(() => setExpanded(true));
      return () => cancelAnimationFrame(frame);
    }
    const timer = window.setTimeout(() => setExpanded(false), 320);
    return () => window.clearTimeout(timer);
  }, [open]);

  if (!open && !expanded) return null;

  return (
    <div
      className={`grid transition-[grid-template-rows] duration-300 ease-in-out ${
        visible ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
      }`}
    >
      <div className="overflow-hidden min-h-0">
        <div
          className={`pt-2 pb-1 transition-all duration-300 ease-out ${
            visible ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-1'
          }`}
        >
          <div className="ml-3 md:ml-6 mr-2 md:mr-3 pl-3 md:pl-5 border-l-[3px] border-amber-400 bg-gradient-to-br from-amber-50/70 via-white to-slate-50/80 rounded-bl-xl shadow-[inset_4px_0_12px_-8px_rgba(245,158,11,0.35)]">
            <div className="px-2 md:px-3 pt-2 pb-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700/80">
                Materiale — această comandă
              </span>
            </div>
            <div className="rounded-xl overflow-hidden border border-amber-100/80 bg-white/90 shadow-sm">
              {children}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function CentralizatorEmbed({
  comandaId,
  orderTitlu,
  orderClient,
  initialNecesar,
  initialMeta,
  initialExtra,
  optionsFurnizori = [],
  onNecesarSaved,
  onExtraChange,
  onDraftStateChange,
}: {
  comandaId: string;
  orderTitlu: string;
  orderClient: string;
  initialNecesar: AprovRow[];
  initialMeta?: NecesarAprovizionareMeta | null;
  initialExtra?: AprovizionareExtra;
  optionsFurnizori?: { id: string; label: string }[];
  onNecesarSaved?: (
    rows: AprovRow[],
    meta?: NecesarAprovizionareMeta | null,
    opts?: { source?: 'load' | 'save' }
  ) => void;
  onExtraChange?: (extra: AprovizionareExtra) => void;
  onDraftStateChange?: (id: string, protectedDraft: boolean) => void;
}) {
  const draft = useAprovizionareDraft(initialNecesar, false);
  const { rows: necesar, setRows: setNecesar } = draft;
  const extrasSave = useSaveAction();
  useUnsavedChanges(() => draft.hasUnsaved() || extrasSave.hasUnsaved());
  const protectedDraft = draft.dirty || draft.saving || extrasSave.dirty || extrasSave.saving;
  useEffect(() => {
    onDraftStateChange?.(comandaId, protectedDraft);
    return () => onDraftStateChange?.(comandaId, false);
  }, [comandaId, protectedDraft, onDraftStateChange]);
  const [necesarMeta, setNecesarMeta] = useState<NecesarAprovizionareMeta | null>(initialMeta ?? null);
  const [showPreturi, setShowPreturi] = useState(!!initialExtra?.show_preturi);
  const [monedaPreturi, setMonedaPreturi] = useState<AprovMoneda>(initialExtra?.moneda_preturi ?? 'EUR');
  const [screenshots, setScreenshots] = useState<string[]>(() => getAprovScreenshots(initialExtra));
  const [materiale, setMateriale] = useState<AprovMaterial[]>([]);
  const [formate, setFormate] = useState<{ id: string; nume: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const lastPersistedFpRef = useRef<string>(fingerprintNecesar(initialNecesar));

  const applyInitial = React.useEffectEvent(() => {
    if (draft.acceptRemote(initialNecesar)) lastPersistedFpRef.current = fingerprintNecesar(initialNecesar);
    setNecesarMeta(initialMeta ?? null);
    if (extrasSave.hasUnsaved()) return;
    const extra = initialExtra ?? {};
    setShowPreturi(!!extra.show_preturi);
    setMonedaPreturi(extra.moneda_preturi ?? 'EUR');
    setScreenshots(getAprovScreenshots(extra));
  });
  useEffect(() => { applyInitial(); }, [comandaId, initialNecesar, initialMeta, initialExtra]);
  const currentHandlers = React.useEffectEvent(() => ({draft, onExtraChange, onNecesarSaved}));

  useEffect(() => {
    let cancelled = false;
    setLoadError('');
    (async () => {
      try {
        const [matRes, fmtRes, cmdRes] = await Promise.all([
          pb.collection('materiale').getFullList<(typeof materiale)[number]>({ sort: 'nume', expand: 'formate_suportate' }),
          pb.collection('formate').getFullList<(typeof formate)[number]>({ sort: 'nume' }),
          pb.collection('comenzi').getOne(comandaId, {
            fields: 'necesar_aprovizionare,necesar_aprovizionare_meta,aprovizionare_extra',
          }),
        ]);
        if (cancelled) return;
        setMateriale(matRes);
        setFormate(fmtRes);
        const raw = cmdRes.necesar_aprovizionare;
        const rows = normalizeNecesarAprovizionare(raw);
        const extra = parseAprovizionareExtra(cmdRes.aprovizionare_extra);
        const show = !!extra.show_preturi;
        const rowsWithPrices = show ? fillAprovPricesFromDb(rows, matRes, fmtRes, true) : rows;
        const {draft, onExtraChange, onNecesarSaved} = currentHandlers();
        if (draft.acceptRemote(rowsWithPrices, rows)) lastPersistedFpRef.current = fingerprintNecesar(rowsWithPrices);
        setNecesarMeta(parseNecesarAprovizionareMeta(cmdRes.necesar_aprovizionare_meta));
        setShowPreturi(show);
        setMonedaPreturi(extra.moneda_preturi ?? 'EUR');
        setScreenshots(getAprovScreenshots(extra));
        onExtraChange?.(extra);
        onNecesarSaved?.(rowsWithPrices, undefined, { source: 'load' });
      } catch (e) {
        console.error(e);
        if (!cancelled) setLoadError('Lista de materiale nu a putut fi încărcată. Reîncearcă înainte de editare.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [comandaId, loadAttempt]);

  useEffect(() => {
    if (loading) return;
    const timer = window.setTimeout(() => {
      const el = document.getElementById(`aprov-materials-header-${comandaId}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [loading, comandaId]);

  const refetchMateriale = async () => {
    try {
      const [matRes, fmtRes] = await Promise.all([
        pb.collection('materiale').getFullList<(typeof materiale)[number]>({ sort: 'nume', expand: 'formate_suportate' }),
        pb.collection('formate').getFullList<(typeof formate)[number]>({ sort: 'nume' }),
      ]);
      setMateriale(matRes);
      setFormate(fmtRes);
    } catch (e) {
      console.error(e);
    }
  };

  const saveNecesar = async (payload = draft.rowsRef.current, sendNotification?: boolean) => {
    return draft.save(async (snapshot, baseRows) => {
      const user = pb.authStore.record;
      const { fingerprint, meta } = await persistNecesarAprovizionare({
        comandaId, payload: snapshot, baseRows, previousFingerprint: lastPersistedFpRef.current,
        orderTitlu, orderClient, notify: sendNotification ? true : 'if_changed', markSeenForUserId: user?.id,
      });
      lastPersistedFpRef.current = fingerprint;
      if (meta) setNecesarMeta(meta);
      onNecesarSaved?.(snapshot, meta, { source: 'save' });
    }, payload);
  };

  const COLOANE = showPreturi ? ['nume', 'format', 'cantitate', 'pret_unitate'] : ['nume', 'format', 'cantitate'];
  const prefix = `aprov-dash-${comandaId}`;
  const focusCell = (rowIdx: number, colName: string, direction: 'next' | 'prev', totalRows: number) => {
    const colIdx = COLOANE.indexOf(colName);
    if (colIdx === -1) return;
    let nextRow = rowIdx;
    let nextCol = colIdx;
    if (direction === 'next') {
      if (colIdx < COLOANE.length - 1) nextCol++;
      else if (rowIdx < totalRows - 1) {
        nextRow++;
        nextCol = 0;
      }
    } else {
      if (colIdx > 0) nextCol--;
      else if (rowIdx > 0) {
        nextRow--;
        nextCol = COLOANE.length - 1;
      }
    }
    const nextId = `${prefix}-${nextRow}-${COLOANE[nextCol]}`;
    const el = document.getElementById(nextId);
    if (el) {
      el.focus();
      (el as HTMLInputElement).select?.();
    }
  };

  const handleGridNavigation = (
    rowIdx: number,
    colName: string,
    directionOrKey: 'prev' | 'next' | 'key',
    totalRows: number,
    ...navigation: [numeric?: boolean, event?: React.KeyboardEvent]
  ) => {
    const [, e] = navigation;
    if (directionOrKey === 'key') {
      if (!e) return;
      if (
        e.key === 'ArrowRight' &&
        (e.target as HTMLInputElement).selectionStart === (e.target as HTMLInputElement).value.length
      ) {
        e.preventDefault();
        focusCell(rowIdx, colName, 'next', totalRows);
        return;
      }
      if (e.key === 'ArrowLeft' && (e.target as HTMLInputElement).selectionStart === 0) {
        e.preventDefault();
        focusCell(rowIdx, colName, 'prev', totalRows);
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        addRow();
        return;
      }
    } else {
      focusCell(rowIdx, colName, directionOrKey, totalRows);
    }
  };

  // Nu salvăm la fiecare rând nou: evită race condition (closure cu necesar vechi) când se adaugă mai multe rânduri rapid; utilizatorul dă „Salvează modificări” o singură dată.
  const addRow = () => {
    const row: AprovRow = {
      id: Math.random().toString(),
      nume: '',
      format: '',
      cantitate: 1,
      status: 'necomandat',
      furnizor: '',
    };
    const next = setNecesar((current) => [...current, row]);
    setTimeout(() => {
      const el = document.getElementById(`${prefix}-${next.length - 1}-nume`);
      if (el) el.focus();
    }, 50);
  };

  const updateRow = <K extends keyof AprovRow>(idx: number, field: K, val: AprovRow[K]) => {
    setNecesar((current) => current.map((row, index) => index === idx ? { ...row, [field]: val } : row));
  };
  const patchRow = (idx: number, patch: Partial<AprovRow>) => {
    setNecesar((current) => current.map((row, index) => index === idx ? { ...row, ...patch } : row));
  };
  const removeRow = (idx: number) => {
    if (!confirm('Stergi randul?')) return;
    const autosave = !draft.dirty && !draft.saving;
    const next = setNecesar((current) => current.filter((_, index) => index !== idx));
    if (autosave) void saveNecesar(next);
  };
  const toggleStatus = (idx: number) => {
    const map: Record<AprovRow['status'], AprovRow['status']> = { necomandat: 'comandat', comandat: 'stoc', stoc: 'necomandat' };
    const autosave = !draft.dirty && !draft.saving;
    const next = setNecesar((current) => current.map((row, index) => index === idx ? { ...row, status: map[row.status] } : row));
    if (autosave) void saveNecesar(next);
  };

  const handleMonedaChange = async (m: AprovMoneda) => {
    setMonedaPreturi(m);
    await extrasSave.run('currency', 'Moneda prețurilor', async () => {
      const saved = await saveAprovizionareExtra(comandaId, { moneda_preturi: m });
      onExtraChange?.(saved);
    });
  };
  const toggleShowPreturi = async () => {
    const next = !showPreturi;
    if (next) setNecesar((prev) => fillAprovPricesFromDb(prev, materiale, formate, true));
    setShowPreturi(next);
    await extrasSave.run('prices', 'Afișarea prețurilor', async () => {
      const saved = await saveAprovizionareExtra(comandaId, { show_preturi: next });
      onExtraChange?.(saved);
    });
  };
  const handleScreenshotsChange = async (next: string[]) => {
    setScreenshots(next);
    await extrasSave.run('images', 'Imaginile de referință', async () => {
      const saved = await saveAprovizionareExtra(comandaId, { screenshots: next });
      onExtraChange?.(saved);
    });
  };

  const optiuniAutocomplete = materiale.map((m) => ({ id: m.id, label: m.nume }));
  const getFormateDisponibile = (row: AprovRow) =>
    buildFormatOptionsForAprov(row.nume, materiale, formate);

  if (loading) {
    return (
      <div className="p-4 bg-slate-50 rounded-b-xl border border-t-0 border-slate-200 text-center text-slate-500 text-sm">
        Se încarcă centralizatorul...
      </div>
    );
  }

  if (loadError) return <div role="alert" className="p-3 text-sm text-rose-700">{loadError}<button type="button" className="ml-2 font-semibold underline" onClick={() => { setLoading(true); setLoadAttempt(attempt => attempt + 1); }}>Reîncearcă încărcarea</button></div>;

  return (
    <div className="border-0 bg-transparent overflow-hidden w-full min-w-0">
      {formatNecesarModificat(necesarMeta) && (
        <div
          className="px-4 py-2 bg-white border-b border-slate-200 text-xs text-slate-600 flex items-center gap-1.5"
          title={formatNecesarModificatFull(necesarMeta) || undefined}
        >
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span>Ultima modificare: {formatNecesarModificat(necesarMeta)}</span>
        </div>
      )}
      <div data-tour="procurement-attachments" className="p-3 bg-white border-b border-slate-200">
        <AprovizionareScreenshotPaste
          screenshots={screenshots}
          onScreenshotsChange={handleScreenshotsChange}
          compact
        />
      </div>
      <div data-tour="procurement-prices" className="px-3 py-2 bg-white border-b border-slate-200 flex justify-end items-center gap-2 flex-wrap">
        {showPreturi && <AprovMonedaToggle value={monedaPreturi} onChange={handleMonedaChange} />}
        <button
          type="button"
          onClick={toggleShowPreturi}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
            showPreturi
              ? 'bg-emerald-600 text-white border-emerald-700'
              : 'bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50'
          }`}
        >
          <Banknote size={14} />
          {showPreturi ? 'Ascunde prețuri' : 'Afișează prețuri'}
        </button>
      </div>
      {(extrasSave.saving || extrasSave.error || extrasSave.savedAt) && <div className="border-b bg-white px-3 py-2"><div className="flex items-start gap-2 text-xs" aria-label="Salvare setări aprovizionare"><span className="shrink-0 text-slate-500">Setări și imagini:</span><div className="min-w-0 flex-1"><SaveFeedback {...extrasSave} message="" /></div></div>{extrasSave.error && <button type="button" disabled={extrasSave.saving} onClick={() => void extrasSave.retry()} className="mt-2 text-xs font-semibold text-indigo-700 disabled:opacity-50">Reîncearcă salvarea setărilor / imaginilor</button>}</div>}
      <AprovizionareDraftStatus {...draft} />
      <TableAprovizionare
        orderId={comandaId}
        title={`Listă Materiale – ${orderTitlu || comandaId}`}
        rows={necesar}
        optionsMain={optiuniAutocomplete}
        optionsSecondary={getFormateDisponibile}
        onAddRow={addRow}
        onImportRows={(copied: AprovRow[]) => setNecesar(current => appendProcurementImport(current, copied))}
        importDisabled={draft.saving}
        onRemoveRow={removeRow}
        onUpdateRow={updateRow}
        onToggleStatus={toggleStatus}
        onNavigate={handleGridNavigation}
        rowIdPrefix={prefix}
        onMaterialAdded={refetchMateriale}
        showPreturi={showPreturi}
        monedaPreturi={monedaPreturi}
        onMonedaPreturiChange={handleMonedaChange}
        onPatchRow={patchRow}
        stocMateriale={materiale}
        stocFormate={formate}
        optionsFurnizori={optionsFurnizori}
        headerAnchorId={`aprov-materials-header-${comandaId}`}
      />

      <div className="p-3 bg-white border-t border-slate-200 flex justify-end">
        <button
          type="button"
          data-tour="procurement-save" disabled={draft.saving}
          onClick={() => { void saveNecesar(draft.rowsRef.current, true); }}
          className="flex items-center gap-1 bg-green-600 text-white px-4 py-1.5 rounded text-xs font-bold hover:bg-green-700 shadow-sm transition"
        >
          <Save size={14} /> Salvează modificări
        </button>
      </div>
    </div>
  );
}

export default function AprovizionareDashboardPage() {
  const router = useRouter();
  const { can, loading: permLoading, homePage } = usePermissions();
  const [orderedOpen, setOrderedOpen] = useState(false);
  const receiptFeature = useAppFeature('procurementReceipts'), transferFeature = useAppFeature('receiptStockTransfers');
  const orderedEnabled = receiptFeature && transferFeature;
  const { user } = useAuth();
  const userId = user?.id as string | undefined;
  const [orders, setOrders] = useState<ComandaAprov[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [necesarByOrderId, setNecesarByOrderId] = useState<Record<string, AprovRow[]>>({});
  const [seenMap, setSeenMap] = useState<Record<string, string>>({});
  const [onlyUnseen, setOnlyUnseen] = useState(false);
  const [ledFilter, setLedFilter] = useState<Record<string, boolean>>(() => loadLedFilter());
  const [ledMenuOpenId, setLedMenuOpenId] = useState<string | null>(null);
  const ledMenuRef = useRef<HTMLDivElement>(null);
  const unseenMigratedRef = useRef(false);
  const [contextMenu, setContextMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const [furnizoriModalOpen, setFurnizoriModalOpen] = useState(false);
  const [optionsFurnizori, setOptionsFurnizori] = useState<{ id: string; label: string }[]>([]);
  const fullscreenForLandscapeRef = useRef(false);
  const [protectedDrafts, setProtectedDrafts] = useState<Set<string>>(new Set());
  const protectedDraftsRef = useRef(new Set<string>());
  const onDraftStateChange = useCallback((id: string, protectedDraft: boolean) => {
    if (protectedDraftsRef.current.has(id) === protectedDraft) return;
    const next = new Set(protectedDraftsRef.current);
    if (protectedDraft) next.add(id); else next.delete(id);
    protectedDraftsRef.current = next;
    setProtectedDrafts(next);
  }, []);

  useEffect(() => {
    loadFurnizoriOptions().then(setOptionsFurnizori);
  }, []);

  const requestLandscapeOnExpand = () => {
    const isPortrait = typeof window !== 'undefined' && window.innerHeight > window.innerWidth;
    const isNarrow = typeof window !== 'undefined' && window.innerWidth < 768;
    if (!isPortrait && !isNarrow) return;
    const doc = typeof document !== 'undefined' ? document.documentElement : null;
    const orient = typeof screen !== 'undefined' ? (screen.orientation as ScreenOrientation & { lock?: (mode: 'landscape') => Promise<void> }) : null;
    if (!doc?.requestFullscreen || !orient?.lock) return;
    doc.requestFullscreen()
      .then(() => {
        fullscreenForLandscapeRef.current = true;
        orient.lock?.('landscape').catch(() => {});
      })
      .catch(() => {});
  };

  const releaseLandscapeOnCollapse = () => {
    if (!fullscreenForLandscapeRef.current) return;
    fullscreenForLandscapeRef.current = false;
    const orient = typeof screen !== 'undefined' ? screen.orientation : null;
    orient?.unlock?.();
    if (typeof document !== 'undefined' && document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
  };

  useEffect(() => {
    if (openId === null) releaseLandscapeOnCollapse();
  }, [openId]);

  useEffect(() => {
    const onFullscreenChange = () => {
      if (typeof document !== 'undefined' && !document.fullscreenElement) fullscreenForLandscapeRef.current = false;
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  useEffect(() => {
    setOnlyUnseen(loadOnlyUnseenFilter());
    if (userId) setSeenMap(loadSeenFingerprints(userId));
  }, [userId]);

  useEffect(() => {
    try {
      localStorage.setItem(APROV_ONLY_UNSEEN_KEY, onlyUnseen ? '1' : '0');
    } catch {}
  }, [onlyUnseen]);

  useEffect(() => {
    if (!userId || orders.length === 0 || unseenMigratedRef.current) return;
    const key = `aprov_necesar_migrated_v1_${userId}`;
    if (typeof window !== 'undefined' && window.localStorage.getItem(key)) {
      unseenMigratedRef.current = true;
      setSeenMap((prev) => ({ ...loadSeenFingerprints(userId), ...prev }));
      return;
    }
    for (const o of orders) {
      markNecesarSeen(userId, o.id, o.necesar_aprovizionare);
    }
    setSeenMap(loadSeenFingerprints(userId));
    try {
      window.localStorage.setItem(key, '1');
    } catch {}
    unseenMigratedRef.current = true;
  }, [userId, orders]);

  const markOrderSeen = (cmd: ComandaAprov) => {
    if (!userId) return;
    const fp = fingerprintNecesar(cmd.necesar_aprovizionare);
    markNecesarSeen(userId, cmd.id, cmd.necesar_aprovizionare);
    setSeenMap((prev) => ({ ...loadSeenFingerprints(userId), ...prev, [cmd.id]: fp }));
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (ledMenuRef.current && !ledMenuRef.current.contains(e.target as Node)) {
        setLedMenuOpenId(null);
      }
    };
    if (ledMenuOpenId) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [ledMenuOpenId]);

  useEffect(() => {
    try {
      localStorage.setItem(APROV_LED_STORAGE_KEY, JSON.stringify(ledFilter));
    } catch {}
  }, [ledFilter]);

  const unseenCount = useMemo(() => {
    if (!userId) return 0;
    return orders.filter((o) =>
      hasUnseenNecesarChanges(o.id, o.necesar_aprovizionare, userId, seenMap, o.necesar_aprovizionare_meta)
    ).length;
  }, [orders, userId, seenMap]);

  const toggleLedFilter = (key: string) => setLedFilter((prev) => ({ ...prev, [key]: !prev[key] }));

  const isOrderUnseen = (cmd: ComandaAprov) =>
    !!userId &&
    hasUnseenNecesarChanges(cmd.id, cmd.necesar_aprovizionare, userId, seenMap, cmd.necesar_aprovizionare_meta);

  const setAprovLed = async (cmd: ComandaAprov, value: typeof APROV_LED_VALUES[number]) => {
    const newFlux = { ...cmd.status_flux, aprovizionare: value };
    try {
      await pb.collection('comenzi').update(cmd.id, { status_flux: newFlux });
      setOrders((prev) => prev.map((c) => (c.id === cmd.id ? { ...c, status_flux: newFlux } : c)));
      setLedMenuOpenId(null);
    } catch (err) {
      console.error(err);
    }
  };

  const ordersRequest = useRef(0);
  const fetchOrders = async () => {
    const request = ++ordersRequest.current;
    try {
      const list = await pb.collection('comenzi').getFullList<ComandaAprov>({
        sort: '-termen_limita',
        filter: 'status != "anulata" || numar != ""', expand: 'cerere_ref',
        fields: 'id,ibee_id,numar,status,cerere_ref,expand.cerere_ref.numar,expand.cerere_ref.stare,client,titlu,termen_limita,status_flux,necesar_aprovizionare,necesar_aprovizionare_meta,aprovizionare_extra',
      });
      if (request !== ordersRequest.current) return;
      const filtered = list.filter((c) => hasAprovizionareActive(c.status_flux));
      setOrders((previous) => {
        const fresh = filtered.map((c) => ({
          ...c,
          necesar_aprovizionare_meta: parseNecesarAprovizionareMeta(c.necesar_aprovizionare_meta),
          aprovizionare_extra: parseAprovizionareExtra(c.aprovizionare_extra),
        }));
        // A refresh may remove a command from these filters. Keep its editor until it is saved or closed explicitly.
        return [...fresh, ...previous.filter(order => protectedDraftsRef.current.has(order.id) && !fresh.some(current => current.id === order.id))];
      });
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      await fetchOrders();
      if (cancelled) return;
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let active = true, unsubscribe: (() => void) | undefined;
    pb.collection('comenzi').subscribe('*', () => { if (active) void fetchOrders(); }).then(stop => { if (active) unsubscribe = stop; else void Promise.resolve(stop()).catch(() => {}); }).catch((err) => console.error('aprovizionare subscribe:', err));
    return () => { active = false; void Promise.resolve(unsubscribe?.()).catch(() => {}); };
  }, []);

  const handleContextMenu = (e: React.MouseEvent, orderId: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (can('meniu_contextual') === 'none') return;
    setContextMenu({ id: orderId, x: e.clientX, y: e.clientY });
  };

  const searchLower = search.trim().toLowerCase();
  const filteredOrders = useMemo(() => {
    let list = orders;
    const fluxVal = (c: ComandaAprov) => c.status_flux?.aprovizionare;
    const selectedLed = (v: string) => ledFilter[v];
    list = list.filter((c) => {
      const v = fluxVal(c);
      return v && selectedLed(v);
    });
    if (onlyUnseen && userId) {
      list = list.filter((c) =>
        hasUnseenNecesarChanges(c.id, c.necesar_aprovizionare, userId, seenMap, c.necesar_aprovizionare_meta)
      );
    }
    if (searchLower) {
      list = list.filter(
        (c) =>
          (c.ibee_id || '').toLowerCase().includes(searchLower) ||
          (c.client || '').toLowerCase().includes(searchLower) ||
          (c.titlu || '').toLowerCase().includes(searchLower)
      );
    }
    if (userId) {
      list = [...list].sort((a, b) => {
        const au = hasUnseenNecesarChanges(a.id, a.necesar_aprovizionare, userId, seenMap, a.necesar_aprovizionare_meta);
        const bu = hasUnseenNecesarChanges(b.id, b.necesar_aprovizionare, userId, seenMap, b.necesar_aprovizionare_meta);
        if (au !== bu) return au ? -1 : 1;
        const at = a.necesar_aprovizionare_meta?.la ? new Date(a.necesar_aprovizionare_meta.la).getTime() : 0;
        const bt = b.necesar_aprovizionare_meta?.la ? new Date(b.necesar_aprovizionare_meta.la).getTime() : 0;
        if (at !== bt) return bt - at;
        return 0;
      });
    }
    for (const order of orders) if (protectedDrafts.has(order.id) && !list.some(current => current.id === order.id)) list = [...list, order];
    return list;
  }, [protectedDrafts, orders, searchLower, ledFilter, onlyUnseen, userId, seenMap]);

  const materialeComune = useMemo(() => {
    const byKey: Record<string, { nume: string; format: string; comenzi: string[]; totalQty: number }> = {};
    const listForMateriale = filteredOrders;
    for (const o of listForMateriale) {
      const rows = normalizeNecesarAprovizionare(o.necesar_aprovizionare) as AprovRow[];
      for (const r of rows) {
        if (!r.nume?.trim()) continue;
        if (r.status !== 'necomandat') continue;
        const key = `${(r.nume || '').toLowerCase()}|||${(r.format || '').toLowerCase()}`;
        if (!byKey[key]) {
          byKey[key] = { nume: r.nume, format: r.format || '-', comenzi: [], totalQty: 0 };
        }
        if (!byKey[key].comenzi.includes(o.ibee_id || o.id)) {
          byKey[key].comenzi.push(o.ibee_id || o.id);
        }
        byKey[key].totalQty += Number(r.cantitate) || 0;
      }
    }
    return Object.values(byKey).filter((m) => m.comenzi.length >= 2);
  }, [filteredOrders]);

  const aprovPerm = can('aprovizionare');
  useEffect(() => {
    if (permLoading) return;
    if (aprovPerm === 'none') router.replace(homePage);
  }, [permLoading, homePage, aprovPerm, router]);

  if (permLoading) return <div className="p-10 text-slate-500">Se încarcă...</div>;
  if (aprovPerm === 'none') return null;

  return (
    <div className="flex min-h-screen bg-slate-100">
      <Sidebar />
      {orderedOpen && <OrderedMaterialsDialog onClose={() => setOrderedOpen(false)} />}
      <main data-procurement-page data-sidebar-page-gutter className="flex-1 min-w-0 w-full md:ml-64 overflow-auto p-3 pt-20 pb-32 md:pt-4 md:pb-28 md:p-4 lg:p-6">
        <div className="w-full min-w-0">
          <div className="flex flex-col gap-3 mb-4 md:flex-row md:items-center md:justify-between md:mb-6">
            <h1 className="text-xl font-bold text-slate-800 flex items-center gap-2 md:text-2xl">
              <Package className="text-amber-600 shrink-0" />
              <span className="truncate">Dashboard Aprovizionare</span>
              <ProcurementTutorial readOnly={aprovPerm !== 'edit'} expanded={!!openId} orderedEnabled={orderedEnabled} receiptsEnabled={receiptFeature} canOpenContext={can('meniu_contextual') !== 'none'} ready={!loading}/>
            </h1>
            <button data-tour="procurement-ordered" type="button" disabled={!orderedEnabled} onClick={() => setOrderedOpen(true)} title={orderedEnabled ? 'Recepții, facturi și retururi' : 'Activează Recepții și Transferul recepțiilor în magazie din funcțiile firmei'} className="min-h-10 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm font-semibold text-indigo-700 disabled:opacity-40">Materiale comandate</button>
            <button
              type="button"
              data-tour="procurement-suppliers" onClick={() => setFurnizoriModalOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 text-sm font-bold hover:bg-amber-100 shrink-0"
            >
              <Truck size={16} /> Furnizori
            </button>
          </div>

          {unseenCount > 0 && (
            <div data-tour="procurement-updates" className="mb-4 flex items-start gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
              <Bell className="w-5 h-5 shrink-0 text-sky-600 mt-0.5" />
              <div>
                <p className="font-semibold">
                  {unseenCount === 1
                    ? '1 comandă are materiale noi sau modificate'
                    : `${unseenCount} comenzi au materiale noi sau modificate`}
                </p>
                <p className="text-xs text-sky-700 mt-0.5">
                  Deschide comanda sau expandează rândul pentru a marca ca văzut.
                </p>
              </div>
            </div>
          )}

          <div data-ui-type-group="procurementControls" className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 mb-4 space-y-4">
            <div data-tour="procurement-search" className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
              <input data-ui-type="procurementControls"
                type="text"
                placeholder="Caută după IBEE, client sau denumire..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 md:py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 text-base md:text-sm"
              />
            </div>
            <div data-tour="procurement-filters" className="flex flex-col gap-2 pt-2 border-t border-slate-100 md:flex-row md:items-center md:gap-3">
              <span className="text-xs font-bold text-slate-500 uppercase shrink-0">Afișează flux:</span>
              <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => toggleLedFilter('oprit')}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 md:py-1 rounded-full border text-xs font-semibold transition touch-manipulation ${ledFilter.oprit ? 'border-red-300 bg-red-50 text-red-700' : 'border-slate-200 bg-slate-50 text-slate-400'}`}
              >
                <span className="w-2.5 h-2.5 rounded-full bg-red-500 border border-red-600" />
                Roșu
              </button>
              <button
                type="button"
                onClick={() => toggleLedFilter('in_curs')}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 md:py-1 rounded-full border text-xs font-semibold transition touch-manipulation ${ledFilter.in_curs ? 'border-yellow-300 bg-yellow-50 text-yellow-700' : 'border-slate-200 bg-slate-50 text-slate-400'}`}
              >
                <span className="w-2.5 h-2.5 rounded-full bg-yellow-400 border border-yellow-500" />
                Galben
              </button>
              <button
                type="button"
                onClick={() => toggleLedFilter('terminat')}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 md:py-1 rounded-full border text-xs font-semibold transition touch-manipulation ${ledFilter.terminat ? 'border-green-300 bg-green-50 text-green-700' : 'border-slate-200 bg-slate-50 text-slate-400'}`}
              >
                <span className="w-2.5 h-2.5 rounded-full bg-green-500 border border-green-600" />
                Verde
              </button>
              <button
                type="button"
                onClick={() => setOnlyUnseen((v) => !v)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 md:py-1 rounded-full border text-xs font-semibold transition touch-manipulation ${onlyUnseen ? 'border-sky-300 bg-sky-50 text-sky-700' : 'border-slate-200 bg-slate-50 text-slate-500'}`}
              >
                <Bell className="w-3.5 h-3.5" />
                Doar modificări noi
                {unseenCount > 0 && (
                  <span className="ml-0.5 min-w-[1.25rem] rounded-full bg-sky-600 px-1.5 py-0.5 text-[10px] font-bold text-white text-center">
                    {unseenCount}
                  </span>
                )}
              </button>
              </div>
            </div>
          </div>

          {protectedDrafts.size > 0 && <p role="status" className="mb-3 text-xs text-amber-800">Comanda cu modificări nesalvate sau salvare în curs rămâne vizibilă și dacă schimbi filtrele.</p>}
          {materialeComune.length > 0 && (
            <div data-tour="procurement-common" className="bg-amber-50 border border-amber-200 rounded-xl p-3 mb-4 md:p-4 overflow-x-auto">
              <h2 className="text-sm font-bold text-amber-800 flex items-center gap-2 mb-2">
                <Layers className="w-4 h-4 shrink-0" />
                Același material în mai multe comenzi
              </h2>
              <p className="text-xs text-amber-700 mb-3">
                Poți comanda o singură dată la furnizor și distribui pe comenzi.
              </p>
              <ul className="space-y-1.5 text-xs md:text-sm">
                {materialeComune.map((m, i) => (
                  <li key={i} className="flex items-start gap-2 flex-wrap">
                    <span className="font-semibold text-slate-800 shrink-0">{m.nume}</span>
                    <span className="text-slate-500 shrink-0">({m.format})</span>
                    <span className="text-amber-700 min-w-0">
                      – în {m.comenzi.length} comenzi: {m.comenzi.join(', ')} · Total cantitate: {m.totalQty}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {loading ? (
            <div className="text-center py-12 text-slate-500">Se încarcă comenzile...</div>
          ) : filteredOrders.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-500">
              {orders.length === 0
                ? 'Nu există comenzi cu fluxul de aprovizionare activ (roșu, galben sau verde).'
                : onlyUnseen
                  ? 'Nicio comandă cu modificări noi la materiale.'
                  : 'Nicio comandă nu corespunde căutării.'}
            </div>
          ) : (
            <div className="space-y-2 w-full min-w-0 transition-[gap] duration-300">
              {filteredOrders.map((cmd) => {
                const isOpen = openId === cmd.id;
                const unseen = isOrderUnseen(cmd);
                const highlightUpdate = unseen && cmd.necesar_aprovizionare_meta?.de !== userId;
                const ledVal = cmd.status_flux?.aprovizionare;
                const modificatLabel = formatNecesarModificat(cmd.necesar_aprovizionare_meta);
                const deadlineDate = cmd.termen_limita ? new Date(cmd.termen_limita) : null;
                const deadlineStr = deadlineDate ? deadlineDate.toLocaleDateString('ro-RO') : '-';
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                const d = deadlineDate ? new Date(deadlineDate) : null;
                if (d) d.setHours(0, 0, 0, 0);
                const daysLeft = d ? Math.ceil((d.getTime() - today.getTime()) / (24 * 60 * 60 * 1000)) : null;
                const deadlineClass =
                  daysLeft === null
                    ? 'text-slate-500'
                    : daysLeft < 0
                      ? 'text-red-600 font-semibold'
                      : daysLeft <= 3
                        ? 'text-amber-600 font-semibold'
                        : daysLeft <= 7
                          ? 'text-amber-500'
                          : 'text-slate-500';
                return (
                  <div
                    key={cmd.id}
                    data-procurement-expanded={isOpen ? "true" : "false"}
                    className={`bg-white rounded-xl border shadow-sm w-full min-w-0 transition-all duration-300 ease-out ${
                      isOpen
                        ? 'border-amber-200 ring-2 ring-amber-200/70 shadow-md z-[1] relative'
                        : openId
                          ? highlightUpdate ? 'border-sky-300 ring-1 ring-sky-200' : 'border-slate-200 opacity-70 hover:opacity-100'
                          : highlightUpdate
                            ? 'border-sky-300 ring-1 ring-sky-200'
                            : 'border-slate-200'
                    }`}
                  >
                    <div
                      onClick={() => {
                        if (openId && protectedDraftsRef.current.has(openId) && !allowAppNavigation()) return;
                        if (isOpen) {
                          releaseLandscapeOnCollapse();
                          setOpenId(null);
                        } else {
                          setOpenId(cmd.id);
                          markOrderSeen(cmd);
                          requestLandscapeOnExpand();
                        }
                      }}
                      onContextMenu={(e) => handleContextMenu(e, cmd.id)}
                      className={`w-full flex flex-col gap-2 p-3 text-left transition-colors duration-300 md:flex-row md:items-center md:gap-3 md:p-4 touch-manipulation shape-card ${
                        isOpen
                          ? 'bg-amber-50/90 hover:bg-amber-50 border-b border-amber-100 rounded-b-none'
                          : highlightUpdate
                            ? 'bg-sky-100 hover:bg-sky-200/80 shadow-[inset_3px_0_0_0_#0284c7]'
                            : 'bg-slate-100 hover:bg-slate-200'
                      }`}
                    >
                      <div data-procurement-header={cmd.id} className="flex items-center gap-2 w-full min-w-0 md:grid md:grid-cols-[1.25rem_4rem_minmax(0,1fr)_minmax(0,1.3fr)_6.5rem_1.75rem_2rem_1.75rem] xl:grid-cols-[1.25rem_4rem_minmax(0,1fr)_minmax(0,1.3fr)_6.5rem_9rem_auto_1.75rem_2rem_1.75rem]">
                        <button type="button" aria-label={`Materiale comand\u0103 ${cmd.ibee_id || cmd.id}`} aria-expanded={isOpen} className="text-slate-500 shrink-0">
                          <ChevronDown
                            className={`w-5 h-5 transition-transform duration-300 ease-out ${
                              isOpen ? 'rotate-0 text-amber-600' : '-rotate-90 text-slate-400'
                            }`}
                          />
                        </button>
                        <span className="flex min-w-0 flex-col gap-0.5"><span data-ui-type="procurementNumber" className="font-mono font-bold text-slate-700">{cmd.ibee_id || (cmd.numar || cmd.expand?.cerere_ref?.numar)?.split('-').pop() || '-'}</span>{esteCerere(cmd) && <span className="w-fit rounded px-1 border text-[9px] font-semibold text-slate-700" style={{ borderColor: STARI_CERERE[stareCerere(cmd)].culoare, background: `${STARI_CERERE[stareCerere(cmd)].culoare}1f` }}>{STARI_CERERE[stareCerere(cmd)].nume}</span>}{unseen && <span className="w-fit rounded bg-sky-100 px-1 text-[9px] font-semibold text-sky-700">Modificat</span>}</span>
                        <span data-ui-type="procurementClient" className="text-slate-600 truncate min-w-0 flex-1">{cmd.client || '-'}</span>
                        <span data-ui-type="procurementTitle" className="hidden md:block text-slate-800 font-medium truncate min-w-0">{cmd.titlu || '-'}</span>
                        <span data-ui-type="procurementDeadline" className={`hidden md:flex text-xs min-w-0 items-center gap-1 ${deadlineClass}`}>
                          <Calendar className="w-4 h-4" />
                          {deadlineStr}
                        </span>
                        <span data-ui-type="procurementMeta" className="hidden min-w-0 xl:block"><AprovModificatInfo meta={cmd.necesar_aprovizionare_meta} className="max-w-full text-[10px]" /></span>
                        <Link
                          href={esteCerere(cmd) ? `${adresaComanda(cmd)}?zona=estimare&tab=aprovizionare` : `/comenzi/${cmd.id}/estimari?tab=aprovizionare`}
                          onClick={(e) => e.stopPropagation()}
                          className="hidden xl:inline text-xs text-amber-600 hover:text-amber-700 font-semibold shrink-0"
                        >
                          {esteCerere(cmd) ? 'Deschide cererea' : 'Deschide comanda'}
                        </Link>
                        <ProcurementOrderNotes orderId={cmd.id} label={cmd.ibee_id || cmd.titlu || cmd.id} value={cmd.aprovizionare_extra?.observatii_comanda} canEdit={aprovPerm === 'edit'} onSaved={extra => setOrders(previous => previous.map(order => order.id === cmd.id ? { ...order, aprovizionare_extra: extra } : order))} />
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const rows = necesarByOrderId[cmd.id] ?? normalizeNecesarAprovizionare(cmd.necesar_aprovizionare) as AprovRow[];
                            const extra = cmd.aprovizionare_extra;
                            exportAprovizionarePdf(cmd, rows, {
                              showPreturi: extra?.show_preturi,
                              screenshots: getAprovScreenshots(extra),
                              moneda: extra?.moneda_preturi ?? 'EUR',
                            });
                          }}
                          className="hidden md:flex shrink-0 w-8 h-8 items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-amber-600 transition"
                          title="Exportă PDF"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <div className="relative shrink-0" ref={ledMenuOpenId === cmd.id ? ledMenuRef : undefined}>
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); setLedMenuOpenId((id) => (id === cmd.id ? null : cmd.id)); }}
                          className="w-7 h-7 flex items-center justify-center rounded-full border-2 shrink-0 hover:ring-2 hover:ring-amber-400/50 transition"
                          data-tour="procurement-flow" title="Alege status flux aprovizionare"
                          style={{
                            backgroundColor:
                              ledVal === 'terminat'
                                ? '#22c55e'
                                : ledVal === 'in_curs'
                                  ? '#eab308'
                                  : ledVal === 'oprit'
                                    ? '#ef4444'
                                    : '#e2e8f0',
                            borderColor:
                              ledVal === 'terminat'
                                ? '#16a34a'
                                : ledVal === 'in_curs'
                                  ? '#ca8a04'
                                  : ledVal === 'oprit'
                                    ? '#dc2626'
                                    : '#cbd5e1',
                          }}
                        >
                          <span className="sr-only">Alege status</span>
                        </button>
                        {ledMenuOpenId === cmd.id && (
                          <div
                            className="absolute right-0 top-full mt-1 z-[200] min-w-[120px] py-1 bg-white rounded-lg border border-slate-200 shadow-xl"
                            onClick={(e) => e.stopPropagation()}
                            style={{ isolation: 'isolate' }}
                          >
                            <button type="button" onClick={() => setAprovLed(cmd, 'oprit')} className="w-full flex items-center gap-2 px-3 py-2 text-left text-xs font-medium hover:bg-red-50 text-red-700">
                              <span className="w-2.5 h-2.5 rounded-full bg-red-500 border border-red-600 shrink-0" />
                              Roșu (oprit)
                            </button>
                            <button type="button" onClick={() => setAprovLed(cmd, 'in_curs')} className="w-full flex items-center gap-2 px-3 py-2 text-left text-xs font-medium hover:bg-yellow-50 text-yellow-700">
                              <span className="w-2.5 h-2.5 rounded-full bg-yellow-400 border border-yellow-500 shrink-0" />
                              Galben (în curs)
                            </button>
                            <button type="button" onClick={() => setAprovLed(cmd, 'terminat')} className="w-full flex items-center gap-2 px-3 py-2 text-left text-xs font-medium hover:bg-green-50 text-green-700">
                              <span className="w-2.5 h-2.5 rounded-full bg-green-500 border border-green-600 shrink-0" />
                              Verde (terminat)
                            </button>
                          </div>
                        )}
                        </div>
                      </div>
                      <div data-ui-type-group="procurementControls" className="flex flex-wrap items-center gap-x-3 gap-y-1 md:hidden pl-9 text-sm">
                        <span data-ui-type="procurementTitle" className="text-slate-800 font-medium truncate w-full">{cmd.titlu || '-'}</span>
                        <span className={`flex items-center gap-1 ${deadlineClass}`}>
                          <Calendar className="w-4 h-4 shrink-0" />
                          {deadlineStr}
                        </span>
                        {modificatLabel && (
                          <AprovModificatInfo meta={cmd.necesar_aprovizionare_meta} />
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const rows = necesarByOrderId[cmd.id] ?? normalizeNecesarAprovizionare(cmd.necesar_aprovizionare) as AprovRow[];
                            const extra = cmd.aprovizionare_extra;
                            exportAprovizionarePdf(cmd, rows, {
                              showPreturi: extra?.show_preturi,
                              screenshots: getAprovScreenshots(extra),
                              moneda: extra?.moneda_preturi ?? 'EUR',
                            });
                          }}
                          className="shrink-0 w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600"
                          title="Exportă PDF"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <Link
                          href={esteCerere(cmd) ? `${adresaComanda(cmd)}?zona=estimare&tab=aprovizionare` : `/comenzi/${cmd.id}/estimari?tab=aprovizionare`}
                          onClick={(e) => e.stopPropagation()}
                          className="text-amber-600 hover:text-amber-700 font-semibold"
                        >
                          {esteCerere(cmd) ? 'Deschide cererea' : 'Deschide comanda'}
                        </Link>
                      </div>
                    </div>
                    <AprovOrderExpand open={isOpen}>
                      <div className="w-full max-w-full min-w-0 overflow-x-auto overflow-y-hidden overscroll-x-contain pb-24" style={{ WebkitOverflowScrolling: 'touch' }}>
                      <CentralizatorEmbed
                        key={cmd.id}
                        comandaId={cmd.id}
                        orderTitlu={cmd.titlu || ''}
                        orderClient={cmd.client || ''}
                        initialNecesar={normalizeNecesarAprovizionare(cmd.necesar_aprovizionare) as AprovRow[]}
                        initialMeta={cmd.necesar_aprovizionare_meta}
                        initialExtra={cmd.aprovizionare_extra}
                        optionsFurnizori={optionsFurnizori}
                        onDraftStateChange={onDraftStateChange}
                        onExtraChange={(extra) => {
                          setOrders((prev) =>
                            prev.map((c) => (c.id === cmd.id ? { ...c, aprovizionare_extra: extra } : c))
                          );
                        }}
                        onNecesarSaved={(rows, meta, opts) => {
                          setNecesarByOrderId((prev) => ({ ...prev, [cmd.id]: rows }));
                          if (userId && opts?.source === 'save' && meta) {
                            const fp = fingerprintNecesar(rows);
                            markNecesarSeen(userId, cmd.id, rows);
                            setSeenMap((prev) => ({
                              ...getEffectiveSeenMap(userId, prev),
                              [cmd.id]: fp,
                            }));
                          }
                          if (opts?.source === 'save' || opts?.source === 'load') {
                            ordersRequest.current++;
                            setOrders((prev) => prev.map((c) => c.id === cmd.id ? { ...c, necesar_aprovizionare: rows, ...(meta ? { necesar_aprovizionare_meta: meta } : {}) } : c));
                          }
                        }}
                      />
                      </div>
                    </AprovOrderExpand>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        {contextMenu && (
          <OrderContextMenu
            orderId={contextMenu.id}
            x={contextMenu.x}
            y={contextMenu.y}
            onClose={() => setContextMenu(null)}
            onUpdate={fetchOrders}
            source="dashboard"
          />
        )}
        <FurnizoriManageModal
          open={furnizoriModalOpen}
          onClose={() => setFurnizoriModalOpen(false)}
          onChanged={(list) =>
            setOptionsFurnizori(list.map((f) => ({ id: f.id, label: f.nume })))
          }
        />
      </main>
    </div>
  );
}
