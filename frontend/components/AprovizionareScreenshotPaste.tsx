"use client";

import PreviewImage from 'next/image';
import React, { useCallback, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ImageIcon, Trash2, ClipboardPaste, X, ZoomIn, Plus, ChevronLeft, ChevronRight } from "lucide-react";
import { compressImageFile } from "@/lib/aprovizionareExtras";

const MAX_IMAGES = 20;

type Props = {
  screenshots: string[];
  onScreenshotsChange: (screenshots: string[]) => void | Promise<void>;
  disabled?: boolean;
  compact?: boolean;
};

export default function AprovizionareScreenshotPaste({
  screenshots,
  onScreenshotsChange,
  disabled = false,
  compact = false,
}: Props) {
  const zoneRef = useRef<HTMLDivElement>(null);
  const [uploading, setUploading] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const addImagesFromList = useCallback(
    async (files: FileList | File[]) => {
      const imageFiles = Array.from(files).filter((f) => f.type.startsWith("image/"));
      if (!imageFiles.length) return;
      const remaining = MAX_IMAGES - screenshots.length;
      if (remaining <= 0) {
        alert(`Maxim ${MAX_IMAGES} imagini per comandă.`);
        return;
      }
      const toAdd = imageFiles.slice(0, remaining);
      if (imageFiles.length > remaining) {
        alert(`Se adaugă doar ${remaining} imagini (limită ${MAX_IMAGES}).`);
      }
      setUploading(true);
      try {
        const compressed = await Promise.all(toAdd.map((f) => compressImageFile(f)));
        await onScreenshotsChange([...screenshots, ...compressed]);
      } catch (e) {
        console.error(e);
        alert("Nu am putut procesa imaginile.");
      } finally {
        setUploading(false);
      }
    },
    [onScreenshotsChange, screenshots]
  );

  const removeAt = useCallback(
    async (index: number) => {
      const next = screenshots.filter((_, i) => i !== index);
      await onScreenshotsChange(next);
      setLightboxIndex((prev) => {
        if (prev === null) return null;
        if (prev === index) return null;
        if (prev > index) return prev - 1;
        return prev;
      });
    },
    [onScreenshotsChange, screenshots]
  );

  const onPaste = useCallback(
    async (e: React.ClipboardEvent) => {
      if (disabled) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      const imageFiles: File[] = [];
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) imageFiles.push(file);
        }
      }
      if (imageFiles.length) {
        e.preventDefault();
        await addImagesFromList(imageFiles);
      }
    },
    [disabled, addImagesFromList]
  );

  const onDrop = useCallback(
    async (e: React.DragEvent) => {
      e.preventDefault();
      if (disabled || !e.dataTransfer.files?.length) return;
      await addImagesFromList(e.dataTransfer.files);
    },
    [disabled, addImagesFromList]
  );

  const thumbClass = compact ? "h-20 w-20" : "h-24 w-24";
  const hasImages = screenshots.length > 0;
  const lightboxSrc = lightboxIndex !== null ? screenshots[lightboxIndex] : null;

  return (
    <>
      <div className="space-y-2">
        {hasImages && (
          <div className="flex flex-wrap items-start gap-2 p-3 rounded-xl border border-slate-200 bg-white">
            <div className="w-full flex items-center justify-between gap-2 mb-1">
              <p className="text-xs font-bold text-slate-600 flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-sky-600 shrink-0" />
                Imagini referință ({screenshots.length})
              </p>
              {!disabled && screenshots.length > 0 && (
                <button
                  type="button"
                  onClick={() => onScreenshotsChange([])}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-red-600 hover:text-red-700"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Șterge toate
                </button>
              )}
            </div>
            {screenshots.map((src, i) => (
              <div key={`${i}-${src.slice(0, 32)}`} className="relative group/thumb shrink-0">
                <button
                  type="button"
                  onClick={() => setLightboxIndex(i)}
                  className={`relative rounded-lg border border-slate-200 overflow-hidden bg-slate-100 cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-sky-400 ${thumbClass}`}
                  title="Click pentru mărire"
                >
                  <PreviewImage unoptimized width={1024} height={768} src={src} alt={`Referință ${i + 1}`} className="object-cover w-full h-full" />
                  <span className="absolute inset-0 flex items-center justify-center bg-black/0 group-hover/thumb:bg-black/25 transition">
                    <ZoomIn className="w-5 h-5 text-white opacity-0 group-hover/thumb:opacity-100 drop-shadow-lg transition" />
                  </span>
                </button>
                {!disabled && (
                  <button
                    type="button"
                    onClick={() => removeAt(i)}
                    className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-red-500 text-white flex items-center justify-center shadow opacity-0 group-hover/thumb:opacity-100 transition hover:bg-red-600"
                    title="Șterge imaginea"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
                <span className="absolute bottom-0.5 left-0.5 text-[11px] font-bold bg-black/50 text-white px-1 rounded">
                  {i + 1}
                </span>
              </div>
            ))}
          </div>
        )}

        <div
          ref={zoneRef}
          tabIndex={disabled ? -1 : 0}
          onPaste={onPaste}
          onDrop={onDrop}
          onDragOver={(e) => e.preventDefault()}
          className={`relative rounded-xl border-2 border-dashed transition outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-200/60 ${
            hasImages ? "border-slate-200 bg-slate-50/80" : "border-slate-300 bg-slate-50 hover:border-sky-300"
          } ${compact ? "min-h-[72px]" : "min-h-[100px]"} ${disabled ? "opacity-60 pointer-events-none" : ""}`}
        >
          <div className="flex flex-col items-center justify-center h-full p-3 text-center min-h-[inherit]">
            {hasImages ? (
              <Plus className={`text-sky-500 mb-1 ${compact ? "w-5 h-5" : "w-6 h-6"}`} />
            ) : (
              <ClipboardPaste className={`text-slate-400 mb-1 ${compact ? "w-6 h-6" : "w-8 h-8"}`} />
            )}
            <p className={`font-semibold text-slate-600 ${compact ? "text-xs" : "text-sm"}`}>
              {uploading
                ? "Se procesează..."
                : hasImages
                  ? "Adaugă încă o imagine"
                  : "Lipește screenshot produs"}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5 max-w-sm">
              Click aici, apoi <kbd className="px-1 bg-slate-200 rounded">Ctrl+V</kbd> sau trage imagini
              {hasImages ? " (se adaugă, nu înlocuiește)" : ""}
            </p>
          </div>
        </div>
      </div>

      {lightboxSrc && lightboxIndex !== null && typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[100000] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
            onClick={() => setLightboxIndex(null)}
            role="dialog"
            aria-modal="true"
            aria-label="Imagine produs mărită"
          >
            <button
              type="button"
              onClick={() => setLightboxIndex(null)}
              className="absolute top-4 right-4 w-10 h-10 flex items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 transition z-10"
              aria-label="Închide"
            >
              <X className="w-6 h-6" />
            </button>
            {screenshots.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setLightboxIndex((lightboxIndex - 1 + screenshots.length) % screenshots.length);
                  }}
                  className="absolute left-4 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 transition z-10"
                  aria-label="Imaginea anterioară"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setLightboxIndex((lightboxIndex + 1) % screenshots.length);
                  }}
                  className="absolute right-4 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 transition z-10"
                  aria-label="Imaginea următoare"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
                <span className="absolute bottom-4 left-1/2 -translate-x-1/2 text-white/80 text-sm font-bold z-10">
                  {lightboxIndex + 1} / {screenshots.length}
                </span>
              </>
            )}
            <PreviewImage unoptimized width={1024} height={768}
              src={lightboxSrc}
              alt={`Referință ${lightboxIndex + 1} – mărit`}
              className="w-auto h-auto max-w-full max-h-[90vh] object-contain rounded-lg shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            />
          </div>,
          document.body
        )}
    </>
  );
}
