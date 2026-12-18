"use client";

import { useEffect, useRef } from 'react';
import { FileText, X } from 'lucide-react';

function Attachment({ file, onRemove }: { file: File; onRemove: () => void }) {
  const imageRef = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (!file.type.startsWith('image/')) return;
    const next = URL.createObjectURL(file);
    if (imageRef.current) imageRef.current.src = next;
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return <div className="relative w-24 overflow-hidden rounded-lg border border-slate-200 bg-slate-50" title={file.name}>
    {file.type.startsWith('image/') ? /* eslint-disable-next-line @next/next/no-img-element -- Local clipboard/file preview with a revocable blob URL. */
      <img ref={imageRef} alt={`Atașament: ${file.name}`} className="h-16 w-full bg-white object-contain" /> : <div className="flex h-12 items-center justify-center text-slate-400"><FileText size={22} /></div>}
    <span className="block truncate px-1.5 py-1 text-[9px] text-slate-500">{file.name}</span><button type="button" aria-label={`Elimină ${file.name}`} onClick={onRemove} className="absolute right-0.5 top-0.5 rounded-full border border-slate-200 bg-white/95 p-0.5 text-slate-600 hover:text-rose-600"><X size={11} /></button>
  </div>;
}
export default function QuickQuoteAttachmentPreview({ files, onRemove }: { files: File[]; onRemove: (index: number) => void }) {
  return <div className="my-2 flex flex-wrap gap-2">{files.map((file, index) => <Attachment key={`${file.name}-${file.lastModified}-${index}`} file={file} onRemove={() => onRemove(index)} />)}</div>;
}
