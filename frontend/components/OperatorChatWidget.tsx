"use client";

import React, { useState, useEffect, useRef } from "react";
import pb from "@/lib/pocketbase";
import { Send } from "lucide-react";

const COLLECTION = "operator_chat";
const LIMIT = 50;

type OperatorMessage = { id: string; text: string; created: string; expand?: { user_id?: { nume_complet?: string; name?: string } } };
function senderLabel(record: OperatorMessage): string {
  const u = record.expand?.user_id;
  if (u?.nume_complet) return String(u.nume_complet).trim();
  if (u?.name) return String(u.name);
  return "Anonim";
}

function formatTime(str: string): string {
  try {
    const d = new Date(str);
    return d.toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

export default function OperatorChatWidget({ utilaj }: { utilaj: string }) {
  const [messages, setMessages] = useState<OperatorMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  const version = useRef(0);
  const load = React.useCallback(() => {
    const request = ++version.current;
    if (!utilaj) return;
    pb.collection(COLLECTION)
      .getList<OperatorMessage>(1, LIMIT, { filter: `utilaj="${utilaj}"`, sort: "-created", expand: "user_id", requestKey: null })
      .then((res) => { if (request === version.current) setMessages(res.items); })
      .catch(() => { if (request === version.current) setMessages([]); });
  }, [utilaj]);

  useEffect(() => {
    if (!utilaj) return;
    load();
    let unsub: (() => void) | null = null;
    pb.collection(COLLECTION)
      .subscribe("*", (e) => {
        if (e.record?.utilaj === utilaj) load();
      })
      .then((u) => { unsub = u; })
      .catch(() => {});
    return () => { unsub?.(); };
  }, [utilaj, load]);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages]);

  const send = async () => {
    const text = input.trimEnd();
    if (!text || !utilaj || sending) return;
    setSending(true);
    try {
      await pb.collection(COLLECTION).create({
        utilaj,
        text,
        user_id: pb.authStore.model?.id || undefined,
      });
      setInput("");
      load();
    } catch (e) {
      console.error(e);
      alert((e instanceof Error && e.message) || "Nu s-a putut trimite mesajul.");
    } finally {
      setSending(false);
    }
  };

  if (!utilaj) return null;

  const recent = [...messages].reverse().slice(-LIMIT);

  return (
    <div className="min-w-0 flex flex-col rounded-lg border border-slate-200 bg-white overflow-hidden h-[5rem]">
      <div
        ref={listRef}
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-2 py-1 space-y-0.5 text-[11px] leading-tight"
      >
        {recent.length === 0 ? (
          <p className="text-slate-400 py-0.5">Niciun mesaj. Scrie pentru operator.</p>
        ) : (
          recent.map((m) => (
            <div key={m.id} className="flex gap-1.5 items-baseline leading-tight">
              <span className="text-slate-500 shrink-0 text-[10px]">{formatTime(m.created)}</span>
              <span className="font-semibold text-slate-600 shrink-0 truncate max-w-[5rem]" title={senderLabel(m)}>{senderLabel(m)}:</span>
              <span className="text-slate-800 min-w-0 whitespace-pre-wrap line-clamp-2 break-words" title={m.text}>{m.text}</span>
            </div>
          ))
        )}
      </div>
      <div className="flex gap-1 p-1 border-t border-slate-200 bg-white shrink-0 items-end">
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          placeholder="Mesaj pentru operator... (Enter = trimite, Shift+Enter = rând nou)"
          rows={1}
          className="flex-1 min-w-0 border border-slate-200 rounded px-2 py-1 text-xs focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 outline-none resize-none min-h-[1.75rem] max-h-[3rem]"
        />
        <button
          type="button"
          onClick={send}
          disabled={sending || !input.trim()}
          className="p-1 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 shrink-0 self-center"
          title="Trimite"
        >
          <Send size={14} />
        </button>
      </div>
    </div>
  );
}
