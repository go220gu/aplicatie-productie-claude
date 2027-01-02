"use client";
import { cautareMentiune, puneMentiunea } from '@/lib/mentiuni';
import { laVedere, useListaMentiuni } from '@/hooks/useListaMentiuni';
import React, { useEffect, useMemo, useRef, useState } from "react";
import pb from "@/lib/pocketbase";
import { sendSmartNotification } from "@/lib/notifications";
import { Send } from "lucide-react";

type Props = {
  taskId: string;
  taskTitle: string;
  taskClient: string;
};

const COLLECTION = "personal_task_chat";
const LIMIT = 200;

function formatTime(str: string): string {
  try {
    const d = new Date(str);
    return d.toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

export default function PersonalTaskChat({ taskId, taskTitle, taskClient }: Props) {
  const [messages, setMessages] = useState<import("pocketbase").RecordModel[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);

  const [users, setUsers] = useState<import("pocketbase").RecordModel[]>([]);
  const [showMentions, setShowMentions] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");

  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const myUser = pb.authStore.model;
  const myName = myUser?.nume_complet || myUser?.name || "Utilizator";

  const load = async () => {
    if (!taskId) return;
    try {
      const res = await pb.collection(COLLECTION).getList(1, LIMIT, {
        filter: `task="${taskId}"`,
        sort: "-created",
        expand: "user_id",
        requestKey: null,
      });
      setMessages(res.items || []);
    } catch {
      setMessages([]);
    }
  };

  useEffect(() => {
    pb.collection("users")
      .getFullList({ requestKey: null })
      .then(setUsers)
      .catch(() => setUsers([]));
  }, []);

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
    return () => {
      disposed = true;
      unsub?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskId]);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages]);

  const filteredUsers = useMemo(() => {
    const q = mentionQuery.trim().toLowerCase();
    if (!q) return [];
    return users.filter((u) => {
      const name = u.name || "";
      return String(name).toLowerCase().includes(q);
    });
  }, [users, mentionQuery]);

  const renderMessageWithMentions = (text: string) => {
    if (!text) return null;
    const parts = text.split(/(@\w+(?: \w+)?)/g);
    return parts.map((part: string, idx: number) => {
      if (part.startsWith("@")) {
        return (
          <span key={idx} className="text-indigo-600 font-bold bg-indigo-50 px-1 rounded">
            {part}
          </span>
        );
      }
      return part;
    });
  };

  const insertMention = (userName: string) => {
    // înlocuiește @query curent cu @nume complet
    const newVal = puneMentiunea(input, userName);
    setInput(newVal);
    setShowMentions(false);
    inputRef.current?.focus();
  };

  const listaMentiuni = useListaMentiuni(showMentions, filteredUsers.map(u => u.name || u.id), mentionQuery, insertMention, () => setShowMentions(false));

  const parseMentionUserIdsFromGlobalTags = async (text: string): Promise<string[]> => {
    const allTags = await pb
      .collection("global_tags")
      .getFullList({ fields: "nume,user_associated", requestKey: null })
      .catch(() => []);

    const mentionedUserIds = new Set<string>();
    const tags = allTags.filter(tag => typeof tag.nume === "string" && tag.nume.trim())
      .sort((a, b) => b.nume.length - a.nume.length);
    for (const match of text.matchAll(/(?:^|[\s([{])@/gu)) {
      const after = text.slice(match.index + match[0].length);
      const tag = tags.find(({ nume }) => after.startsWith(nume) && /^(?:$|[\s.,!?;:)\]}])/u.test(after.slice(nume.length)));
      if (typeof tag?.user_associated === "string" && tag.user_associated) mentionedUserIds.add(tag.user_associated);
    }

    // exclude user curent dacă a fost menționat accidental
    if (myUser?.id) mentionedUserIds.delete(myUser.id);
    return Array.from(mentionedUserIds);
  };

  const send = async () => {
    const text = input.trimEnd();
    if (!text || sending) return;
    if (!myUser?.id) return;

    setSending(true);
    setInput("");

    const tempText = text;
    try {
      const mentionedUserIds = await parseMentionUserIdsFromGlobalTags(tempText);
      const isWhisper = mentionedUserIds.length > 0;

      await pb.collection(COLLECTION).create({
        task: taskId,
        text: tempText,
        user_id: myUser.id,
      });

      if (isWhisper) {
        await sendSmartNotification(
          "comanda_mention",
          {
            titlu: taskTitle || "",
            client: taskClient || "",
            nume_utilizator: myName,
            mesaj: tempText.slice(0, 100),
          },
          mentionedUserIds,
          `/personal-tasks/${taskId}`
        );
      }
    } catch (e) {
      console.error(e);
      alert("Eroare la trimitere mesaj.");
      setInput(tempText);
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  };

  return (
    <div className="min-w-0 flex flex-col rounded-lg border border-slate-200 bg-slate-50 overflow-hidden relative">
      <div ref={listRef} className="flex-1 min-h-0 overflow-y-auto px-2 py-2 space-y-2 text-[12px] leading-tight">
        {messages.length === 0 ? (
          <p className="text-slate-400 py-2 text-center">Nu există mesaje. Scrie un mesaj...</p>
        ) : (
          [...messages]
            .reverse()
            .slice(-LIMIT)
            .map((m) => {
              const isMe = pb.authStore.model?.id === m.user_id;
              const userNume =
                m.expand?.user_id?.nume_complet || m.expand?.user_id?.name || "Anonim";
              return (
                <div key={m.id} className={`flex ${isMe ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[85%] rounded-lg p-2 shadow-sm ${
                      isMe ? "bg-indigo-100 text-slate-800" : "bg-white border border-slate-200"
                    }`}
                  >
                    <span className="text-[11px] font-bold text-slate-500 block mb-1">
                      {userNume} • {formatTime(m.created)}
                    </span>
                    {m.text && <p className="text-[12px] whitespace-pre-wrap">{renderMessageWithMentions(m.text)}</p>}
                  </div>
                </div>
              );
            })
        )}
      </div>

      {showMentions && filteredUsers.length > 0 && (
        <div role="listbox" aria-label="Colegi" className="absolute bottom-16 left-2 bg-white border border-slate-300 shadow-xl rounded-md w-64 max-h-48 overflow-y-auto z-50">
          <div className="text-xs font-bold text-slate-400 bg-slate-50 p-2 border-b">Menționează colegi...</div>
          {filteredUsers.map((u, i) => {
            const label = u.name || u.id;
            return (
              <div
                key={u.id} ref={laVedere(i === listaMentiuni.activ)} role="option" aria-selected={i === listaMentiuni.activ}
                className="p-2 aria-selected:bg-indigo-50 hover:bg-indigo-50 cursor-pointer flex items-center gap-2 text-sm text-slate-700"
                onClick={() => insertMention(label)}
              >
                <div className="w-6 h-6 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 font-bold text-xs">
                  {(String(u.name || "?")[0] || "U").toUpperCase()}
                </div>
                <span className="truncate">{label}</span>
              </div>
            );
          })}
        </div>
      )}

      <div className="flex gap-1 p-2 border-t border-slate-200 bg-white items-end relative">
        <textarea
          ref={inputRef}
          value={input}
          onChange={(e) => {
            const val = e.target.value;
            setInput(val);
            const cautat = cautareMentiune(val);
            setShowMentions(cautat !== null);
            if (cautat !== null) setMentionQuery(cautat);
          }}
          onKeyDown={(e) => {
            if (listaMentiuni.tasta(e)) return;
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          placeholder="Scrie mesaj... (Enter=trimite, Shift+Enter=rând nou, @pentru whisper)"
          rows={1}
          className="flex-1 min-w-0 border border-slate-200 rounded px-2 py-1 text-xs focus:ring-1 focus:ring-teal-500 focus:border-teal-500 outline-none resize-none max-h-[120px] min-h-[36px]"
        />
        <button
          type="button"
          onClick={send}
          disabled={sending || !input.trim()}
          className="p-2 bg-teal-600 text-white rounded hover:bg-teal-700 disabled:opacity-50 shrink-0 self-center"
          title="Trimite"
        >
          <Send size={14} />
        </button>
      </div>
    </div>
  );
}

