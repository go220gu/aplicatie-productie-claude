"use client";
import PreviewImage from 'next/image';
import React, { useEffect, useMemo, useState } from "react";
import pb from "@/lib/pocketbase";
import { Trash2, FileText, Image as ImageIcon, UploadCloud, ExternalLink } from "lucide-react";

type Props = {
  taskId: string;
  onFilesChange?: () => void;
  enablePasteZone?: boolean;
};

const COLLECTION = "personal_task_files";

function isPdf(name?: string) {
  return String(name || "").toLowerCase().endsWith(".pdf");
}

function isImage(name?: string) {
  const s = String(name || "").toLowerCase();
  return s.endsWith(".png") || s.endsWith(".jpg") || s.endsWith(".jpeg") || s.endsWith(".gif") || s.endsWith(".webp");
}

export default function PersonalTaskFiles({ taskId, onFilesChange, enablePasteZone }: Props) {
  const [files, setFiles] = useState<import("pocketbase").RecordModel[]>([]);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const load = async () => {
    if (!taskId) return;
    try {
      const res = await pb.collection(COLLECTION).getFullList({
        filter: `task="${taskId}"`,
        sort: "-created",
        requestKey: null,
      });
      setFiles(res);
    } catch {
      setFiles([]);
    }
  };

  useEffect(() => {
    if (!taskId) return;
    load();
    let disposed = false;
    let unsub: (() => void) | null = null;
    pb.collection(COLLECTION)
      .subscribe("*", (e) => {
        const recTask = e?.record?.task;
        if (recTask === taskId || recTask?.id === taskId) load();
      })
      .then((u) => {
        if (disposed) void u(); else unsub = u;
      })
      .catch(() => {});
    return () => { disposed = true; unsub?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskId]);

  const uploadFiles = async (list: File[]) => {
    if (!list?.length) return;
    setUploading(true);
    try {
      for (const f of list) {
        const isImg = f.type.startsWith("image/");
        const isPdf = f.name.toLowerCase().endsWith(".pdf");
        if (!isImg && !isPdf) continue;
        const formData = new FormData();
        formData.append("task", taskId);
        formData.append("imagine", f);
        await pb.collection(COLLECTION).create(formData);
      }
      onFilesChange?.();
      await load();
    } catch (err) {
      console.error(err);
      alert("Eroare la upload fișier(e).");
    } finally {
      setUploading(false);
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    await uploadFiles(Array.from(e.target.files));
    e.target.value = "";
  };

  useEffect(() => {
    if (!enablePasteZone || !taskId) return;
    const handlePaste = async (e: ClipboardEvent) => {
      try {
        if (!e.clipboardData?.files || e.clipboardData.files.length === 0) return;
        const arr = Array.from(e.clipboardData.files);
        await uploadFiles(arr);
      } catch (err) {
        console.error(err);
      }
    };
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enablePasteZone, taskId]);

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (!enablePasteZone) return;
    if (!e.dataTransfer?.files?.length) return;
    await uploadFiles(Array.from(e.dataTransfer.files));
  };

  const remove = async (id: string) => {
    if (!confirm("Ștergi fișierul atașat?")) return;
    try {
      await pb.collection(COLLECTION).delete(id);
      onFilesChange?.();
      load();
    } catch (e) {
      console.error(e);
    }
  };

  const accept = "image/*,application/pdf";

  const summary = useMemo(() => {
    const count = files.length;
    const pdfCount = files.filter((x) => isPdf(x.imagine)).length;
    return { count, pdfCount };
  }, [files]);

  return (
    <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
      <div className="flex items-center justify-between p-2.5 bg-slate-50 border-b border-slate-200">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
          <UploadCloud size={14} className="text-indigo-600" />
          Atașamente
        </div>
        <div className="text-[11px] text-slate-400 font-bold">
          {summary.count} fișier(e){summary.pdfCount ? ` • ${summary.pdfCount} PDF` : ""}
        </div>
      </div>

      <div className="p-2.5 space-y-2">
        {enablePasteZone && (
          <div
            className={`rounded-xl border border-dashed p-3 text-sm transition ${
              dragActive ? "border-indigo-400 bg-indigo-50" : "border-slate-300 bg-slate-50"
            }`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
          >
            <div className="font-bold text-slate-700 flex items-center gap-2">
              <span>Ctrl+V</span>
              <span className="text-[12px] text-slate-500 font-bold">(poze/PDF)</span>
            </div>
            <div className="text-[12px] text-slate-500 mt-1">Poți lipi sau trage aici fișierele.</div>
          </div>
        )}

        <div className="flex items-center gap-2">
          <input type="file" multiple accept={accept} onChange={handleUpload} disabled={uploading} className="text-xs" />
          <div className="text-[11px] text-slate-400">{enablePasteZone ? "sau selectează fișiere" : "poze + PDF"}</div>
        </div>

        {files.length === 0 ? (
          <div className="text-center text-xs text-slate-400 italic py-6">Niciun fișier.</div>
        ) : (
          <div className="grid grid-cols-1 gap-2">
            {files.map((f) => {
              const url = pb.files.getURL(f, f.imagine);
              const name = f.imagine || "fișier";
              const showImg = isImage(name);
              return (
                <div key={f.id} className="flex gap-2 items-start rounded-lg border border-slate-100 p-2.5 bg-slate-50">
                  <div className="w-20 shrink-0 flex items-center justify-center">
                    {showImg ? (
                      <PreviewImage unoptimized width={80} height={64} src={url} alt={name} className="w-20 h-16 object-cover rounded border border-slate-200 bg-white" />
                    ) : (
                      <div className="w-20 h-16 flex items-center justify-center rounded border border-slate-200 bg-white">
                        {isPdf(name) ? <FileText size={18} className="text-red-600" /> : <ImageIcon size={18} className="text-slate-500" />}
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[12px] font-bold text-slate-700 truncate" title={name}>{name}</div>
                    <div className="flex gap-2 mt-2">
                      <a
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[12px] text-indigo-600 hover:underline flex items-center gap-1"
                      >
                        <ExternalLink size={14} />
                        Deschide
                      </a>
                      <button
                        type="button"
                        onClick={() => remove(f.id)}
                        className="text-[12px] text-red-600 hover:text-red-800 flex items-center gap-1"
                      >
                        <Trash2 size={14} />
                        Șterge
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

