"use client";

import PreviewImage from 'next/image';
import React from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, FileText, FileImage, Presentation } from "lucide-react";
import pb from "@/lib/pocketbase";
import { isReferintaImage, isReferintaPdf, isReferintaPpt, getReferintaDisplayName } from "@/lib/referinteVizualeFiles";

export type ReferintaListItem =
  | {
      type: "file";
      orderIndex: number;
      id: string;
      /** Record complet PocketBase (necesar collectionId pentru pb.files.getURL) */
      data: {
        id: string;
        imagine: string;
        nume_original?: string;
        collectionId?: string;
        collectionName?: string;
        [key: string]: unknown;
      };
    }
  | { type: "separator"; orderIndex: number; id: string; titlu?: string };

function FileTypeIcon({ name, className = "w-5 h-5" }: { name: string; className?: string }) {
  if (isReferintaPdf(name)) return <FileText className={`${className} text-red-500 shrink-0`} />;
  if (isReferintaPpt(name)) return <Presentation className={`${className} text-orange-500 shrink-0`} />;
  if (isReferintaImage(name)) return <FileImage className={`${className} text-blue-500 shrink-0`} />;
  return <FileText className={`${className} text-slate-500 shrink-0`} />;
}

function SortableReferintaRow({
  item,
  isReadOnly,
  onOpenFile,
  onDeleteFile,
  onUpdateSeparator,
  onDeleteSeparator,
}: {
  item: ReferintaListItem;
  isReadOnly: boolean;
  onOpenFile: (fileId: string) => void;
  onDeleteFile: (fileId: string) => void;
  onUpdateSeparator: (id: string, titlu: string) => void;
  onDeleteSeparator: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
    disabled: isReadOnly,
  });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.85 : 1,
    zIndex: isDragging ? 10 : undefined,
  };

  if (item.type === "separator") {
    return (
      <div
        ref={setNodeRef}
        style={style}
        className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-lg px-2 py-2"
      >
        {!isReadOnly && (
          <button
            type="button"
            className="p-1.5 rounded hover:bg-amber-100 text-amber-700 cursor-grab active:cursor-grabbing shrink-0 touch-none"
            {...attributes}
            {...listeners}
            title="Trage pentru reordonare"
          >
            <GripVertical size={16} />
          </button>
        )}
        <span className="text-[10px] font-bold uppercase text-amber-700 shrink-0">Separator</span>
        <input
          type="text"
          value={item.titlu ?? ""}
          onChange={(e) => onUpdateSeparator(item.id, e.target.value)}
          disabled={isReadOnly}
          className="flex-1 min-w-0 text-sm font-semibold bg-white border border-amber-200 rounded px-2 py-1"
          placeholder="Titlu separator PDF"
        />
        {!isReadOnly && (
          <button
            type="button"
            onClick={() => onDeleteSeparator(item.id)}
            className="text-red-500 hover:text-red-700 text-xs font-bold px-2 shrink-0"
          >
            Șterge
          </button>
        )}
      </div>
    );
  }

  const thumbUrl =
    typeof pb.files.getURL === "function"
      ? pb.files.getURL(item.data, item.data.imagine, { thumb: "100x100" })
      : pb.files.getUrl(item.data, item.data.imagine, { thumb: "100x100" });
  const displayName = getReferintaDisplayName(item.data.id, item.data.imagine, item.data.nume_original);

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-2 py-2 hover:border-blue-300 hover:bg-slate-50/80 transition group"
    >
      {!isReadOnly && (
        <button
          type="button"
          className="p-1.5 rounded hover:bg-slate-100 text-slate-500 cursor-grab active:cursor-grabbing shrink-0 touch-none"
          {...attributes}
          {...listeners}
          title="Trage pentru reordonare"
        >
          <GripVertical size={16} />
        </button>
      )}
      <button
        type="button"
        onClick={() => onOpenFile(item.data.id)}
        className="flex items-center gap-3 flex-1 min-w-0 text-left"
      >
        {isReferintaImage(item.data.imagine) && thumbUrl ? (
          <PreviewImage unoptimized width={40} height={40}
            src={thumbUrl}
            alt=""
            className="w-10 h-10 rounded object-cover border border-slate-200 shrink-0 bg-slate-50"
            loading="lazy"
            onError={(e) => {
              // fallback fără thumb dacă serverul nu generază miniatură
              const el = e.currentTarget;
              const full =
                typeof pb.files.getURL === "function"
                  ? pb.files.getURL(item.data, item.data.imagine)
                  : pb.files.getUrl(item.data, item.data.imagine);
              if (full && el.src !== full) el.src = full;
            }}
          />
        ) : (
          <div className="w-10 h-10 rounded border border-slate-200 bg-slate-50 flex items-center justify-center shrink-0">
            <FileTypeIcon name={item.data.imagine} />
          </div>
        )}
        <span className="flex-1 min-w-0 text-sm font-medium text-slate-800 break-all leading-snug">
          {displayName}
        </span>
      </button>
      {!isReadOnly && (
        <button
          type="button"
          onClick={() => onDeleteFile(item.data.id)}
          className="text-red-400 hover:text-red-600 text-lg font-bold px-2 shrink-0 opacity-70 group-hover:opacity-100"
          title="Șterge"
        >
          ×
        </button>
      )}
    </div>
  );
}

export default function ReferinteVizualeSortableList({
  items,
  isReadOnly,
  onOpenFile,
  onDeleteFile,
  onUpdateSeparator,
  onDeleteSeparator,
}: {
  items: ReferintaListItem[];
  isReadOnly: boolean;
  onOpenFile: (fileId: string) => void;
  onDeleteFile: (fileId: string) => void;
  onUpdateSeparator: (id: string, titlu: string) => void;
  onDeleteSeparator: (id: string) => void;
}) {
  if (items.length === 0) {
    return (
      <p className="text-sm text-slate-400 italic py-4 text-center">
        Niciun fișier încă. Trage fișiere aici sau apasă pe zonă pentru a selecta.
      </p>
    );
  }

  return (
    <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
      {items.map((item) => (
        <SortableReferintaRow
          key={item.id}
          item={item}
          isReadOnly={isReadOnly}
          onOpenFile={onOpenFile}
          onDeleteFile={onDeleteFile}
          onUpdateSeparator={onUpdateSeparator}
          onDeleteSeparator={onDeleteSeparator}
        />
      ))}
    </div>
  );
}
