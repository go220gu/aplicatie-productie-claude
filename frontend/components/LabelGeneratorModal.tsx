"use client";

import { EscapeInchide } from '@/hooks/useEscape';
import React, { useEffect, useMemo, useState } from "react";
import {
  X,
  Download,
  Tags,
  Plus,
  Trash2,
  QrCode,
  Type,
  PackageOpen,
  ArrowUp,
  Copy,
  Pencil,
  Check,
} from "lucide-react";
import { FragileLabelArt, ThisSideUpLabelArt } from "@/components/LabelSymbolArt";
import {
  A4_H,
  A4_W,
  LABEL_SIZES,
  LabelDefinition,
  LabelKind,
  LabelSizeId,
  exportLabelsPdf,
  getQrDataUrl,
  fontPtToPx,
  getQrCaptionFontPt,
  getTextFontSizePt,
  getLabelTextFontPt,
  getMaxLabelFontPt,
  LABEL_TEXT_PAD_MM,
  layoutLabelTextLines,
  mmToPx,
  newLabelId,
  packLabelsOnA4,
  PREVIEW_UI_SCALE,
} from "@/lib/labelGenerator";

const KIND_OPTIONS: { id: LabelKind; label: string; icon: React.ReactNode; needsText: boolean }[] = [
  { id: "text", label: "Text", icon: <Type size={14} />, needsText: true },
  { id: "qr", label: "Cod QR", icon: <QrCode size={14} />, needsText: true },
  { id: "fragile", label: "Fragile", icon: <PackageOpen size={14} />, needsText: false },
  { id: "this_side_up", label: "This side up", icon: <ArrowUp size={14} />, needsText: false },
];

const qrUrlCache = new Map<string, string>();

function QrPreviewImage({ text, sizePx }: { text: string; sizePx: number }) {
  const key = text.trim() || " ";
  return <QrImage key={key} content={key} sizePx={sizePx} />;
}

function QrImage({ content, sizePx }: { content: string; sizePx: number }) {
  const [src, setSrc] = useState(() => qrUrlCache.get(content) ?? null);
  useEffect(() => {
    if (src) return;
    let cancelled = false;
    getQrDataUrl(content)
      .then((url) => {
        if (cancelled) return;
        qrUrlCache.set(content, url);
        setSrc(url);
      })
      .catch(() => {
        if (!cancelled) setSrc(null);
      });
    return () => {
      cancelled = true;
    };
  }, [content, src]);

  if (!src) {
    return (
      <div
        className="bg-slate-100 border border-slate-300 animate-pulse"
        style={{ width: sizePx, height: sizePx }}
      />
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="QR" width={sizePx} height={sizePx} className="block" />
  );
}

/** Conținut la dimensiune reală (mm→px); scalarea vizuală se face în ScaledLabelFrame. */
function ScaledLabelFrame({
  widthMm,
  heightMm,
  scale,
  children,
  className = "",
}: {
  widthMm: number;
  heightMm: number;
  scale: number;
  children: React.ReactNode;
  className?: string;
}) {
  const innerW = mmToPx(widthMm);
  const innerH = mmToPx(heightMm);

  return (
    <div
      className={`overflow-hidden shrink-0 relative ${className}`}
      style={{ width: innerW * scale, height: innerH * scale }}
    >
      <div
        className="absolute top-0 left-0"
        style={{
          width: innerW,
          height: innerH,
          transform: `scale(${scale})`,
          transformOrigin: "top left",
        }}
      >
        {children}
      </div>
    </div>
  );
}

function LabelTextBlock({
  text,
  labelWidthMm,
  labelHeightMm,
  fontPt: customFontPt,
}: {
  fontPt?: number;
  text: string;
  labelWidthMm: number;
  labelHeightMm: number;
}) {
  const lines = useMemo(
    () => layoutLabelTextLines(text, labelWidthMm, labelHeightMm,LABEL_TEXT_PAD_MM,getLabelTextFontPt(labelHeightMm,customFontPt)),
    [text, labelWidthMm, labelHeightMm,customFontPt]
  );
  const fontPt = getLabelTextFontPt(labelHeightMm,customFontPt);
  const fontSizePx = fontPtToPx(fontPt);
  const lineHeightPx = fontSizePx * 1.22;
  const padPx = mmToPx(LABEL_TEXT_PAD_MM);

  return (
    <div
      className="box-border flex flex-col items-center justify-center text-center bg-white"
      style={{
        width: mmToPx(labelWidthMm),
        height: mmToPx(labelHeightMm),
        padding: padPx,
      }}
    >
      {lines.map((line, i) => (
        <div
          key={`${i}-${line}`}
          className="w-full font-semibold text-slate-800"
          style={{
            fontSize: fontSizePx,
            lineHeight: `${lineHeightPx}px`,
          }}
        >
          {line}
        </div>
      ))}
    </div>
  );
}

function PreviewLabel({
  def,
  w,
  h,
  scale,
}: {
  def: LabelDefinition;
  w: number;
  h: number;
  scale: number;
}) {
  const padMm = Math.min(w, h) * 0.08;
  const qrSideMm = Math.min(w, h) - padMm * 2;
  const captionLines = useMemo(() => {
    if (def.kind !== "qr") return [];
    const captionHmm = h - qrSideMm - padMm * 2;
    if (captionHmm < 4) return [];
    return layoutLabelTextLines(def.text, w, captionHmm, padMm, getQrCaptionFontPt(h));
  }, [def.kind, def.text, w, h, qrSideMm, padMm]);

  const innerW = mmToPx(w);
  const innerH = mmToPx(h);

  return (
    <ScaledLabelFrame widthMm={w} heightMm={h} scale={scale} className="border border-slate-400">
      {def.kind === "text" && (
        <LabelTextBlock fontPt={def.fontPt} text={def.text || "Text"} labelWidthMm={w} labelHeightMm={h} />
      )}
      {def.kind === "qr" && (
        <div
          className="flex flex-col items-center justify-between bg-white box-border"
          style={{ width: innerW, height: innerH, padding: mmToPx(padMm) }}
        >
          <div className="flex-1 flex items-center justify-center w-full">
            <QrPreviewImage text={def.text} sizePx={mmToPx(qrSideMm)} />
          </div>
          {captionLines.length > 0 && (
            <div className="w-full flex flex-col items-center shrink-0" style={{ paddingBottom: mmToPx(padMm * 0.5) }}>
              {captionLines.map((line, i) => {
                const capPt = getQrCaptionFontPt(h);
                const capPx = fontPtToPx(capPt);
                return (
                  <div
                    key={`cap-${i}`}
                    className="w-full text-center text-slate-500"
                    style={{ fontSize: capPx, lineHeight: `${capPx * 1.15}px` }}
                  >
                    {line}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
      {def.kind === "fragile" && <FragileLabelArt widthMm={w} heightMm={h} />}
      {def.kind === "this_side_up" && <ThisSideUpLabelArt widthMm={w} heightMm={h} />}
    </ScaledLabelFrame>
  );
}

function LabelFontControl({heightMm,value,onChange}:{heightMm:number;value?:number;onChange:(fontPt:number|undefined)=>void}) {
  const automatic=getTextFontSizePt(heightMm),maximum=getMaxLabelFontPt(heightMm);
  return <div className="space-y-1"><label className="block text-xs font-bold text-slate-600">Dimensiune font text (pt)<span className="mt-1 flex items-center gap-2"><input aria-label="Dimensiune font text (pt)" type="number" min={4} max={maximum} step={.5} value={value??''} placeholder={`${automatic.toFixed(1)} · automat`} onChange={event=>onChange(event.target.value===''?undefined:event.target.valueAsNumber)} onBlur={()=>{if(value!==undefined)onChange(getLabelTextFontPt(heightMm,value));}} className="min-w-0 flex-1 rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"/><button type="button" className="rounded border border-slate-300 px-2 py-1.5 text-xs font-medium" onClick={()=>onChange(undefined)}>Automat</button></span></label><p className="text-[10px] text-slate-500">4–{maximum} pt · Se aplică în previzualizare și PDF. Un font mai mare permite mai puține rânduri.</p></div>;
}

function LabelEditorFields({
  value,
  onChange,
  compact,
}: {
  value: Pick<LabelDefinition, "sizeId" | "kind" | "text" | "count" | "fontPt">;
  onChange: (patch: Partial<LabelDefinition>) => void;
  compact?: boolean;
}) {
  const kindMeta = KIND_OPTIONS.find((k) => k.id === value.kind)!;
  return (
    <div className={`space-y-2 ${compact ? "" : "pt-1"}`}>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="text-[10px] font-bold text-slate-500 uppercase">Dimensiune</label>
          <select
            value={value.sizeId}
            onChange={(e) => onChange({ sizeId: e.target.value as LabelSizeId })}
            className="w-full mt-0.5 border border-slate-300 rounded px-2 py-1 text-xs bg-white"
          >
            {(Object.keys(LABEL_SIZES) as LabelSizeId[]).map((id) => (
              <option key={id} value={id}>
                {LABEL_SIZES[id].name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-[10px] font-bold text-slate-500 uppercase">Tip</label>
          <select
            value={value.kind}
            onChange={(e) => onChange({ kind: e.target.value as LabelKind })}
            className="w-full mt-0.5 border border-slate-300 rounded px-2 py-1 text-xs bg-white"
          >
            {KIND_OPTIONS.map((k) => (
              <option key={k.id} value={k.id}>
                {k.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      {kindMeta.needsText && (
        <div>
          <label className="text-[10px] font-bold text-slate-500 uppercase">
            {value.kind === "qr" ? "Conținut QR" : "Text"}
          </label>
          <textarea
            value={value.text}
            onChange={(e) => onChange({ text: e.target.value })}
            rows={2}
            className="w-full mt-0.5 border border-slate-300 rounded px-2 py-1 text-xs resize-none"
          />
        </div>
      )}
      {value.kind==='text'&&<LabelFontControl heightMm={LABEL_SIZES[value.sizeId].h} value={value.fontPt} onChange={fontPt=>onChange({fontPt})}/>}
      <div>
        <label className="text-[10px] font-bold text-slate-500 uppercase">Copii</label>
        <input
          type="number"
          min={1}
          max={200}
          value={value.count}
          onChange={(e) => onChange({ count: Number(e.target.value) })}
          className="w-full mt-0.5 border border-slate-300 rounded px-2 py-1 text-xs font-mono font-bold"
        />
      </div>
    </div>
  );
}

export default function LabelGeneratorModal({ onClose }: { onClose: () => void }) {
  const [draftSize, setDraftSize] = useState<LabelSizeId>("medium");
  const [draftKind, setDraftKind] = useState<LabelKind>("text");
  const [draftText, setDraftText] = useState("");
  const [draftCount, setDraftCount] = useState(1);
  const [draftFontPt,setDraftFontPt]=useState<number|undefined>(undefined);
  const [labels, setLabels] = useState<LabelDefinition[]>([]);
  const [exporting, setExporting] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<LabelDefinition | null>(null);

  const pages = useMemo(() => packLabelsOnA4(labels), [labels]);
  const previewScale = PREVIEW_UI_SCALE;
  const totalLabels = useMemo(
    () => labels.reduce((s, l) => s + Math.max(1, l.count), 0),
    [labels]
  );

  const kindMeta = KIND_OPTIONS.find((k) => k.id === draftKind)!;

  const updateLabel = (id: string, patch: Partial<LabelDefinition>) => {
    setLabels((prev) =>
      prev.map((l) => {
        if (l.id !== id) return l;
        const next = { ...l, ...patch };
        if (patch.count !== undefined) {
          next.count = Math.max(1, Math.min(200, Math.round(patch.count)));
        }
        const needsText = KIND_OPTIONS.find((k) => k.id === next.kind)?.needsText;
        if (!needsText) next.text = "";
        return next;
      })
    );
  };

  const startEdit = (l: LabelDefinition) => {
    setEditingId(l.id);
    setEditDraft({ ...l });
  };

  const saveEdit = () => {
    if (!editDraft || !editingId) return;
    const meta = KIND_OPTIONS.find((k) => k.id === editDraft.kind);
    if (meta?.needsText && !editDraft.text.trim()) {
      alert("Completează textul.");
      return;
    }
    updateLabel(editingId, {
      sizeId: editDraft.sizeId,
      kind: editDraft.kind,
      text: editDraft.text.trim(),
      count: editDraft.count,
      fontPt:editDraft.fontPt===undefined?undefined:getLabelTextFontPt(LABEL_SIZES[editDraft.sizeId].h,editDraft.fontPt),
    });
    setEditingId(null);
    setEditDraft(null);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditDraft(null);
  };

  const addLabel = () => {
    if (kindMeta.needsText && !draftText.trim()) {
      alert("Completează textul etichetei.");
      return;
    }
    setLabels((prev) => [
      ...prev,
      {
        id: newLabelId(),
        sizeId: draftSize,
        kind: draftKind,
        text: kindMeta.needsText ? draftText.trim() : "",
        count: Math.max(1, Math.min(200, draftCount)),
        ...(draftKind==='text'&&draftFontPt!==undefined?{fontPt:getLabelTextFontPt(LABEL_SIZES[draftSize].h,draftFontPt)}:{}),
      },
    ]);
    if (draftKind !== "text" && draftKind !== "qr") {
      setDraftText("");
    }
  };

  const addPreset = (kind: LabelKind, sizeId: LabelSizeId = "medium", count = 1) => {
    setLabels((prev) => [
      ...prev,
      {
        id: newLabelId(),
        sizeId,
        kind,
        text: "",
        count,
      },
    ]);
  };

  const removeLabel = (id: string) => {
    if (editingId === id) cancelEdit();
    setLabels((prev) => prev.filter((l) => l.id !== id));
  };

  const duplicateLabel = (id: string) => {
    const src = labels.find((l) => l.id === id);
    if (!src) return;
    setLabels((prev) => [...prev, { ...src, id: newLabelId() }]);
  };

  const handleExport = async () => {
    if (!labels.length) {
      alert("Adaugă cel puțin o etichetă.");
      return;
    }
    setExporting(true);
    try {
      const ok = await exportLabelsPdf(labels);
      if (!ok) alert("Nu s-a putut genera PDF-ul.");
    } catch (e) {
      console.error(e);
      alert("Eroare la export PDF.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/70 z-[100] flex items-center justify-center p-4 backdrop-blur-sm animate-in fade-in zoom-in duration-200 font-sans">
      <div role="dialog" aria-modal="true" aria-label="Generator de etichete" className="bg-white rounded-xl shadow-2xl w-full max-w-6xl overflow-hidden flex flex-col h-[95vh]">
        <EscapeInchide inchide={onClose}/>
        <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50 shrink-0">
          <div className="flex items-center gap-3">
            <div className="bg-teal-600 p-2 rounded-lg text-white shadow-md">
              <Tags size={24} />
            </div>
            <div>
              <h3 className="font-bold text-xl text-slate-900">Generator Etichete</h3>
              <p className="text-xs text-slate-500 font-medium">Layout A4 · text · QR · simboluri standard</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-red-600 hover:bg-red-50 p-2 rounded-full transition">
            <X size={24} />
          </button>
        </div>

        <div className="flex flex-1 overflow-hidden">
          <div className="w-[360px] bg-slate-50/80 border-r border-slate-200 flex flex-col overflow-y-auto shrink-0">
            <div className="p-5 space-y-5 flex-1">
              <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-100 space-y-3">
                <h4 className="text-xs font-bold text-slate-500 uppercase">Dimensiune etichetă</h4>
                <div className="grid grid-cols-1 gap-2">
                  {(Object.keys(LABEL_SIZES) as LabelSizeId[]).map((id) => {
                    const s = LABEL_SIZES[id];
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setDraftSize(id)}
                        className={`text-left px-3 py-2 rounded-lg border text-xs font-bold transition ${
                          draftSize === id
                            ? "bg-teal-600 text-white border-teal-600"
                            : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                        }`}
                      >
                        {s.name} ({s.w}×{s.h} mm) <span className="opacity-80 font-normal">· {s.hint}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-100 space-y-3">
                <h4 className="text-xs font-bold text-slate-500 uppercase">Tip conținut</h4>
                <div className="grid grid-cols-2 gap-2">
                  {KIND_OPTIONS.map((k) => (
                    <button
                      key={k.id}
                      type="button"
                      onClick={() => setDraftKind(k.id)}
                      className={`flex items-center gap-2 px-2 py-2 rounded-lg border text-xs font-bold transition ${
                        draftKind === k.id
                          ? "bg-slate-800 text-white border-slate-800"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {k.icon} {k.label}
                    </button>
                  ))}
                </div>

                {kindMeta.needsText && (
                  <div>
                    <label className="text-xs font-bold text-slate-600 block mb-1">
                      {draftKind === "qr" ? "Conținut QR (URL / text)" : "Text etichetă"}
                    </label>
                    <textarea
                      value={draftText}
                      onChange={(e) => setDraftText(e.target.value)}
                      rows={3}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-teal-500 resize-none"
                      placeholder={draftKind === "qr" ? "https://..." : "Ex: Client X · Comandă #1234"}
                    />
                    {draftKind === "qr" && draftText.trim() && (
                      <div className="mt-2 flex items-center gap-2 p-2 bg-slate-50 rounded-lg border border-slate-200">
                        <span className="text-[10px] font-bold text-slate-500">Previzualizare QR:</span>
                        <QrPreviewImage text={draftText} sizePx={56} />
                      </div>
                    )}
                  </div>
                )}

                {draftKind==='text'&&<LabelFontControl heightMm={LABEL_SIZES[draftSize].h} value={draftFontPt} onChange={setDraftFontPt}/>}

                <div>
                  <label className="text-xs font-bold text-slate-600 block mb-1">Copii (pe foaie)</label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={draftCount}
                    onChange={(e) => setDraftCount(Number(e.target.value))}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono font-bold"
                  />
                </div>

                <button
                  type="button"
                  onClick={addLabel}
                  className="w-full bg-teal-600 hover:bg-teal-700 text-white py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2"
                >
                  <Plus size={16} /> Adaugă etichetă
                </button>
              </div>

              <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-100 space-y-2">
                <h4 className="text-xs font-bold text-slate-500 uppercase">Preseturi rapide</h4>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => addPreset("fragile", "medium", 4)}
                    className="text-xs font-bold px-2 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100"
                  >
                    + Fragile ×4
                  </button>
                  <button
                    type="button"
                    onClick={() => addPreset("this_side_up", "medium", 4)}
                    className="text-xs font-bold px-2 py-1.5 rounded-lg border border-blue-200 bg-blue-50 text-blue-900 hover:bg-blue-100"
                  >
                    + This side up ×4
                  </button>
                </div>
              </div>

              {labels.length > 0 && (
                <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-100 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-slate-500 uppercase">
                      Listă ({labels.length} tipuri · {totalLabels} buc)
                    </h4>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm("Ștergi toate etichetele din listă?")) {
                          cancelEdit();
                          setLabels([]);
                        }
                      }}
                      className="text-[10px] font-bold text-red-600 hover:underline"
                    >
                      Golește
                    </button>
                  </div>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {labels.map((l) => {
                      const size = LABEL_SIZES[l.sizeId];
                      const kind = KIND_OPTIONS.find((k) => k.id === l.kind)?.label || l.kind;
                      const isEditing = editingId === l.id && editDraft;

                      return (
                        <div
                          key={l.id}
                          className={`rounded-lg border text-xs ${
                            isEditing ? "border-teal-400 bg-teal-50/50" : "border-slate-200 bg-slate-50"
                          }`}
                        >
                          {isEditing ? (
                            <div className="p-2 space-y-2">
                              <LabelEditorFields
                                value={editDraft}
                                onChange={(patch) => setEditDraft((d) => (d ? { ...d, ...patch } : d))}
                                compact
                              />
                              {editDraft.kind === "qr" && editDraft.text.trim() && (
                                <div className="flex justify-center py-1">
                                  <QrPreviewImage text={editDraft.text} sizePx={64} />
                                </div>
                              )}
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={saveEdit}
                                  className="flex-1 bg-teal-600 text-white py-1.5 rounded font-bold flex items-center justify-center gap-1"
                                >
                                  <Check size={14} /> Salvează
                                </button>
                                <button
                                  type="button"
                                  onClick={cancelEdit}
                                  className="px-3 py-1.5 rounded border border-slate-300 bg-white font-bold text-slate-600"
                                >
                                  Anulează
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-start justify-between gap-2 p-2">
                              <div className="min-w-0 flex items-start gap-2">
                                {l.kind === "qr" && l.text.trim() ? (
                                  <QrPreviewImage text={l.text} sizePx={36} />
                                ) : null}
                                <div className="min-w-0">
                                  <div className="font-bold text-slate-800">
                                    {kind} · {size.name} ×{l.count}{l.kind==='text'&&l.fontPt!==undefined?` · ${l.fontPt} pt`:''}
                                  </div>
                                  {l.text && (
                                    <div className="text-slate-500 truncate mt-0.5" title={l.text}>
                                      {l.text}
                                    </div>
                                  )}
                                </div>
                              </div>
                              <div className="flex gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => startEdit(l)}
                                  className="p-1 rounded hover:bg-white text-slate-500"
                                  title="Editează"
                                >
                                  <Pencil size={14} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => duplicateLabel(l.id)}
                                  className="p-1 rounded hover:bg-white text-slate-500"
                                  title="Duplică"
                                >
                                  <Copy size={14} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeLabel(l.id)}
                                  className="p-1 rounded hover:bg-red-50 text-red-600"
                                  title="Șterge"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="p-5 pt-0">
              <button
                type="button"
                onClick={handleExport}
                disabled={exporting || !labels.length}
                className="w-full bg-slate-800 hover:bg-slate-900 text-white py-3 rounded-xl font-bold shadow-md flex items-center justify-center gap-2 text-sm disabled:opacity-50"
              >
                <Download size={16} /> {exporting ? "Se generează..." : "Export PDF A4"}
              </button>
            </div>
          </div>

          <div className="flex-1 bg-slate-100 overflow-auto p-6">
            <div className="text-xs font-bold text-slate-500 uppercase mb-3">
              Previzualizare · {pages.length} {pages.length === 1 ? "foaie" : "foi"} A4
            </div>
            {pages.length === 0 ? (
              <div className="h-full min-h-[320px] flex items-center justify-center text-slate-400 text-sm italic">
                Adaugă etichete în stânga pentru previzualizare.
              </div>
            ) : (
              <div className="space-y-6">
                {pages.map((page, pi) => (
                  <div key={pi} className="inline-block">
                    <div className="text-[10px] font-bold text-slate-500 mb-1">Foaia {pi + 1}</div>
                    <div
                      className="bg-white shadow-lg border border-slate-300 relative"
                      style={{
                        width: mmToPx(A4_W) * previewScale,
                        height: mmToPx(A4_H) * previewScale,
                      }}
                    >
                      {page.items.map((item, ii) => (
                        <div
                          key={`${pi}-${ii}`}
                          className="absolute"
                          style={{
                            left: mmToPx(item.x) * previewScale,
                            top: mmToPx(item.y) * previewScale,
                          }}
                        >
                          <PreviewLabel def={item.def} w={item.w} h={item.h} scale={previewScale} />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
