"use client";

import { useEscape } from '@/hooks/useEscape';
import PreviewImage from 'next/image';
import React, { useState, useCallback, useEffect, useRef } from 'react';
import { getReferintaDisplayName, downloadReferintaFile } from '@/lib/referinteVizualeFiles';
import { X, ChevronLeft, ChevronRight, ZoomIn, ZoomOut, Maximize2, Download, Presentation, Trash2 } from 'lucide-react';

type Simulare = { id: string; imagine: string; nume_original?: string; [key: string]: unknown };

type Props = {
  items: Simulare[];
  initialIndex: number;
  getFileUrl: (sim: Simulare) => string;
  onClose: () => void;
  onDelete?: (id: string) => void;
};

const isPdf = (filename: string) => filename?.toLowerCase().endsWith('.pdf');
const isPptx = (filename: string) => filename?.toLowerCase().endsWith('.pptx') || filename?.toLowerCase().endsWith('.ppt');

export default function ReferinteVizualeViewer({ items, initialIndex, getFileUrl, onClose, onDelete }: Props) {
  const [index, setIndex] = useState(initialIndex);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);

  const sim = items[index];
  const total = items.length;
  const hasPrev = total > 1 && index > 0;
  const hasNext = total > 1 && index < total - 1;

  const goPrev = useCallback(() => { setIndex((i) => Math.max(0, i - 1)); setZoom(1); setPan({ x: 0, y: 0 }); }, []);
  const goNext = useCallback(() => { setIndex((i) => Math.min(total - 1, i + 1)); setZoom(1); setPan({ x: 0, y: 0 }); }, [total]);

  useEscape(onClose);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' && hasPrev) goPrev();
      if (e.key === 'ArrowRight' && hasNext) goNext();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hasPrev, hasNext, goPrev, goNext]);

  const handleWheel = (e: React.WheelEvent) => {
    if (!sim || isPdf(sim.imagine) || isPptx(sim.imagine)) return;
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.15 : 0.15;
    setZoom((z) => Math.min(5, Math.max(0.3, z + delta)));
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (!sim || isPdf(sim.imagine) || isPptx(sim.imagine)) return;
    if (e.button === 0 && zoom > 1) { setIsPanning(true); setPanStart({ x: e.clientX - pan.x, y: e.clientY - pan.y }); }
  };
  const handleMouseMove = (e: React.MouseEvent) => {
    if (isPanning) setPan({ x: e.clientX - panStart.x, y: e.clientY - panStart.y });
  };
  const handleMouseUp = () => setIsPanning(false);
  const handleMouseLeave = () => setIsPanning(false);

  if (!sim) return null;

  const url = getFileUrl(sim);
  const displayName = getReferintaDisplayName(sim.id, sim.imagine, sim.nume_original);
  const pdf = isPdf(sim.imagine);
  const pptx = isPptx(sim.imagine);
  const image = !pdf && !pptx;

  const download = async () => {
    if (downloading) return;
    setDownloading(true); setDownloadError('');
    try { await downloadReferintaFile(url, displayName); }
    catch (error) { setDownloadError(error instanceof Error ? error.message : 'Descărcarea nu a reușit.'); }
    finally { setDownloading(false); }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Referințe vizuale" className="fixed inset-0 z-[100] flex flex-col bg-black/95" onMouseUp={handleMouseUp} onMouseLeave={handleMouseLeave} onMouseMove={handleMouseMove}>
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2 bg-black/50 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-3 text-white">
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-white/10 transition" title="Închide (ESC)"><X size={22} /></button>
          <span className="text-sm font-medium truncate max-w-[200px] md:max-w-xs" title={displayName}>{displayName}</span>
          <span className="text-white/60 text-sm">{(index + 1)} / {total}</span>
        </div>
        <div className="flex items-center gap-2">
          {total > 1 && (
            <>
              <button onClick={goPrev} disabled={!hasPrev} className="p-2 rounded-lg hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none transition" title="Anterior"><ChevronLeft size={22} /></button>
              <button onClick={goNext} disabled={!hasNext} className="p-2 rounded-lg hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none transition" title="Următorul"><ChevronRight size={22} /></button>
            </>
          )}
          {image && (
            <div className="flex items-center gap-1 ml-2 pl-2 border-l border-white/20">
              <button onClick={() => setZoom((z) => Math.max(0.3, z - 0.25))} className="p-2 rounded-lg hover:bg-white/10 transition" title="Mărire"><ZoomOut size={20} /></button>
              <span className="text-white/80 text-xs min-w-[3rem] text-center">{Math.round(zoom * 100)}%</span>
              <button onClick={() => setZoom((z) => Math.min(5, z + 0.25))} className="p-2 rounded-lg hover:bg-white/10 transition" title="Micșorare"><ZoomIn size={20} /></button>
              <button onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }} className="p-2 rounded-lg hover:bg-white/10 transition" title="Reset zoom"><Maximize2 size={18} /></button>
            </div>
          )}
          <button type="button" onClick={() => void download()} disabled={downloading} className="p-2 rounded-lg hover:bg-white/10 transition text-white disabled:opacity-40" title="Descarcă cu numele original" aria-label="Descarcă cu numele original"><Download size={20} /></button>
          {onDelete && (
            <button onClick={() => { if (confirm('Ștergi această referință?')) { onDelete(sim.id); onClose(); } }} className="p-2 rounded-lg hover:bg-red-500/20 text-red-400 transition" title="Șterge"><Trash2 size={16} aria-hidden="true"/></button>
          )}
        </div>
      </div>

      {downloadError && <p role="alert" className="px-4 py-2 text-sm text-red-200">{downloadError}</p>}
      {/* Content */}
      <div ref={containerRef} className="flex-1 overflow-hidden flex items-center justify-center p-4 min-h-0" onWheel={handleWheel} style={{ cursor: image && zoom > 1 && isPanning ? 'grabbing' : image && zoom > 1 ? 'grab' : 'default' }}>
        {image && (
          <div className="w-full h-full flex items-center justify-center overflow-hidden" onMouseDown={handleMouseDown}>
            <PreviewImage unoptimized width={1024} height={768}
              src={url}
              alt={displayName}
              className="w-auto h-auto max-w-full max-h-full object-contain select-none"
              style={{ transform: `scale(${zoom}) translate(${pan.x}px, ${pan.y}px)`, pointerEvents: 'none' }}
              draggable={false}
            />
          </div>
        )}
        {pdf && (
          <iframe src={url} className="w-full h-full rounded-lg bg-white" title={displayName} />
        )}
        {pptx && (
          <div className="w-full h-full flex flex-col items-center justify-center text-white/90 p-8">
            <Presentation size={64} className="mb-4 text-white/60" />
            <p className="text-center mb-4">Preview pentru PowerPoint nu este disponibil în browser.</p>
            <button type="button" onClick={() => void download()} disabled={downloading} className="inline-flex items-center gap-2 px-4 py-2 bg-white/20 hover:bg-white/30 rounded-lg font-medium transition disabled:opacity-40">
              <Download size={18} /> Descarcă fișierul
            </button>
            <p className="text-xs text-white/50 mt-4">Poți deschide fișierul în Microsoft PowerPoint sau Google Slides.</p>
          </div>
        )}
      </div>
    </div>
  );
}
