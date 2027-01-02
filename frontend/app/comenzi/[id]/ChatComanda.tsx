"use client";
import { cautareMentiune, puneMentiunea } from '@/lib/mentiuni';
import { laVedere, useListaMentiuni } from '@/hooks/useListaMentiuni';
import Image from "next/image";
import { useState, useEffect, useRef, useEffectEvent } from "react";
import { Trash2, Mic, MicOff, Paperclip, Camera, Smile } from "lucide-react";
import pb from "@/lib/pocketbase";
import { sendFromRule, sendSmartNotification } from "@/lib/notifications";
import {
  buildComentariuStergereMesaj,
  canDeleteComentariu,
  getComentariuUserName,
  type ComentariuRecord,
} from "@/lib/chatComentarii";

const COMMON_EMOJIS = ["👍", "✅", "❌", "😂", "😊", "🎉", "🔥", "❤️", "👀", "🙏", "🐛", "🔧"];

type ChatUser = { id: string; name?: string; email: string };
type MentionTag = { nume: string; user_associated?: string };
type SpeechResult = { isFinal: boolean; 0?: { transcript: string } };
type SpeechCtor = new () => SpeechRecognitionLike;

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<SpeechResult> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

function getSpeechRecognitionCtor(): SpeechCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as Window & { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

type ChatComandaProps = {
  comandaId: string;
  /** UI mărită + camera pentru angajații din hală */
  variant?: "default" | "hala";
};

export default function ChatComanda(props: ChatComandaProps) {
  return <OrderConversation key={props.comandaId} {...props} />;
}

function OrderConversation({ comandaId, variant = "default" }: ChatComandaProps) {
  const isHala = variant === "hala";
  const [comentarii, setComentarii] = useState<ComentariuRecord[]>([]);
  const [mesajNou, setMesajNou] = useState("");
  const [files, setFiles] = useState<File[]>([]); 
  const [loading, setLoading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [speechError, setSpeechError] = useState("");
  
  const [users, setUsers] = useState<ChatUser[]>([]);
  const [personTags, setPersonTags] = useState<MentionTag[]>([]);
  const [showMentions, setShowMentions] = useState(false);
  const [showEmojis, setShowEmojis] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");
  
  const containerRef = useRef<HTMLDivElement>(null);
  // MODIFICARE 1: Ref-ul este acum pentru TextArea
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const composerRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const committedSpeechTextRef = useRef("");
  const mesajNouRef = useRef("");
  const wantListeningRef = useRef(false);

  const scrollToBottom = () => { 
      setTimeout(() => { 
          if (containerRef.current) { 
              containerRef.current.scrollTo({ top: containerRef.current.scrollHeight, behavior: 'smooth' }); 
          } 
      }, 100); 
  };

  /** Modul Hală (mobil): aduce câmpul + butoanele de chat în ecran */
  const scrollComposerIntoView = () => {
    if (!isHala) return;
    setTimeout(() => {
      composerRef.current?.scrollIntoView({ behavior: "smooth", block: "end", inline: "nearest" });
    }, 120);
  };

  const resizeTextarea = () => {
    if (!inputRef.current) return;
    const el = inputRef.current;
    // Pe Hală: doar crește cu textul (nu micșora — utilizatorul poate redimensiona manual)
    if (isHala) {
      const maxPx = Math.round(window.innerHeight * 0.36);
      const minPx = 72;
      const needed = Math.max(minPx, Math.min(el.scrollHeight, maxPx));
      const current = el.offsetHeight || minPx;
      if (needed > current) el.style.height = `${needed}px`;
      else if (!el.style.height) el.style.height = `${minPx}px`;
      el.style.overflowY = el.scrollHeight > el.clientHeight ? "auto" : "hidden";
      return;
    }
    el.style.height = "auto";
    const maxPx = 150;
    const next = Math.min(el.scrollHeight, maxPx);
    el.style.height = `${Math.max(next, 40)}px`;
    el.style.overflowY = el.scrollHeight > maxPx ? "auto" : "hidden";
  };

  const onHalaResizeHandlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!inputRef.current) return;
    e.preventDefault();
    const el = inputRef.current;
    const startY = e.clientY;
    const startH = el.offsetHeight;
    const maxPx = Math.round(window.innerHeight * 0.36);
    const target = e.currentTarget;
    target.setPointerCapture(e.pointerId);

    const onMove = (ev: PointerEvent) => {
      const next = Math.max(72, Math.min(maxPx, startH + (ev.clientY - startY)));
      el.style.height = `${next}px`;
      el.style.overflowY = el.scrollHeight > el.clientHeight ? "auto" : "hidden";
    };
    const onUp = (ev: PointerEvent) => {
      target.releasePointerCapture(ev.pointerId);
      target.removeEventListener("pointermove", onMove);
      target.removeEventListener("pointerup", onUp);
      target.removeEventListener("pointercancel", onUp);
    };
    target.addEventListener("pointermove", onMove);
    target.addEventListener("pointerup", onUp);
    target.addEventListener("pointercancel", onUp);
  };

  const stopSpeechRecognition = () => {
    wantListeningRef.current = false;
    try {
      recognitionRef.current?.stop();
    } catch {}
    setIsListening(false);
  };

  const startSpeechRecognition = () => {
    setSpeechError("");
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setSpeechSupported(false);
      setSpeechError("Browserul nu suportă dictarea vocală. Folosește Chrome pe Android.");
      return;
    }

    // Oprim orice sesiune veche
    try {
      recognitionRef.current?.abort();
    } catch {}

    const recognition = new Ctor();
    recognition.lang = "ro-RO";
    // continuous=false + restart controlat evită dublarea pe Android Chrome
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    // Textul deja scris rămâne "ancoră"; sesiunea curentă se reconstruiește mereu din event.results
    const existing = mesajNouRef.current.trim();
    committedSpeechTextRef.current = existing ? `${existing} ` : "";
    wantListeningRef.current = true;

    recognition.onresult = (event) => {
      let sessionFinal = "";
      let sessionInterim = "";

      // IMPORTANT: reconstruim mereu din TOATE rezultatele sesiunii curente,
      // nu acumulăm incremental (altfel pe Android se dublează/triplează).
      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i];
        const text = (result?.[0]?.transcript || "").trim();
        if (!text) continue;
        if (result.isFinal) {
          sessionFinal += (sessionFinal ? " " : "") + text;
        } else {
          sessionInterim += (sessionInterim ? " " : "") + text;
        }
      }

      const parts = [committedSpeechTextRef.current.trim(), sessionFinal, sessionInterim].filter(Boolean);
      const next = parts.join(" ").replace(/\s+/g, " ").trim();
      mesajNouRef.current = next;
      setMesajNou(next);
      setTimeout(resizeTextarea, 0);
    };

    recognition.onerror = (event) => {
      const code = event?.error || "";
      if (code === "aborted") return;
      if (code === "no-speech") {
        // Pauză scurtă — repornim dacă încă vrem să ascultăm
        return;
      }
      if (code === "not-allowed" || code === "service-not-allowed") {
        setSpeechError("Permite accesul la microfon pentru dictare.");
        wantListeningRef.current = false;
        setIsListening(false);
        return;
      }
      if (code === "network") {
        setSpeechError("Dictarea are nevoie de internet.");
        wantListeningRef.current = false;
        setIsListening(false);
        return;
      }
      setSpeechError("Eroare la dictare. Încearcă din nou.");
      wantListeningRef.current = false;
      setIsListening(false);
    };

    recognition.onend = () => {
      // Ancorăm textul finalizat înainte de o eventuală repornire
      const current = mesajNouRef.current.trim();
      committedSpeechTextRef.current = current ? `${current} ` : "";

      if (wantListeningRef.current) {
        // Mic delay ca să nu se lipească sesiunile și să reprimească același fragment
        window.setTimeout(() => {
          if (!wantListeningRef.current || recognitionRef.current !== recognition) return;
          try {
            recognition.start();
            setIsListening(true);
          } catch {
            wantListeningRef.current = false;
            setIsListening(false);
          }
        }, 250);
        return;
      }
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      setIsListening(true);
      setSpeechSupported(true);
    } catch {
      setSpeechError("Nu am putut porni microfonul.");
      wantListeningRef.current = false;
      setIsListening(false);
    }
  };

  const toggleSpeechRecognition = () => {
    if (isListening) stopSpeechRecognition();
    else startSpeechRecognition();
  };

  useEffect(() => {
    mesajNouRef.current = mesajNou;
  }, [mesajNou]);

  useEffect(() => {
    setSpeechSupported(!!getSpeechRecognitionCtor());
    return () => {
      wantListeningRef.current = false;
      try {
        recognitionRef.current?.abort();
      } catch {}
    };
  }, []);

  const refreshSequence = useRef({ requested: 0, applied: 0 });
  const refreshChat = async (shouldScroll = false, force = false) => {
      const sequence = refreshSequence.current;
      const version = ++sequence.requested;
      try {
          const records = await pb.collection('comentarii').getList<ComentariuRecord>(1, 500, {
              filter: `comanda_id = "${comandaId}"`, 
              sort: 'created', 
              expand: 'user_id,sters_de',
              requestKey: null 
          });
          
          if (version <= sequence.applied) return;
          sequence.applied = version;
          setComentarii(prev => {
              if (!force && prev.length === records.items.length && prev.length > 0) {
                const unchanged = prev.every((p, i) => {
                  const n = records.items[i];
                  return (
                    p.id === n.id &&
                    !!p.sters === !!n.sters &&
                    p.text === n.text &&
                    p.atasament === n.atasament &&
                    p.sters_la === n.sters_la
                  );
                });
                if (unchanged) return prev;
              }
              return records.items;
          });
          
          if (shouldScroll) scrollToBottom();
      } catch (err) { console.error("Err chat:", err); }
  };

  const refreshFromTimer = useEffectEvent(refreshChat);
  const showComposer = useEffectEvent(scrollComposerIntoView);
  useEffect(() => {
    pb.collection('users').getFullList<ChatUser>({ fields: 'id,name', requestKey: null }).then(setUsers).catch(console.error);
    pb.collection('global_tags')
      .getFullList<MentionTag>({ requestKey: null, filter: 'tip="persoana"', fields: 'nume,user_associated', sort: 'nume' })
      .then(setPersonTags)
      .catch(console.error);
    const sequence = refreshSequence.current;
    void refreshFromTimer(true);

    const interval = setInterval(() => { void refreshFromTimer(false); }, 2000);
    let composerTimer: number | undefined;
    if (isHala) {
      showComposer();
      composerTimer = window.setTimeout(showComposer, 350);
    }

    return () => {
      sequence.applied = sequence.requested;
      clearInterval(interval);
      if (composerTimer) window.clearTimeout(composerTimer);
    };
  }, [comandaId, isHala]);

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => { 
      const val = e.target.value; 
      mesajNouRef.current = val;
      setMesajNou(val); 
      
      // Auto-resize logic
      resizeTextarea();

      const cautat = cautareMentiune(val);
      setShowMentions(cautat !== null);
      if (cautat !== null) setMentionQuery(cautat);
  };

  const insertMention = (mentionLabel: string) => {
    const newVal = puneMentiunea(mesajNou, mentionLabel);
    mesajNouRef.current = newVal;
    setMesajNou(newVal);
    setShowMentions(false);
    inputRef.current?.focus();
  };
  const addEmoji = (emoji: string) => { setMesajNou(prev => prev + emoji); setShowEmojis(false); inputRef.current?.focus(); };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files && e.target.files.length > 0) {
          const selected = Array.from(e.target.files);
          setFiles((prev) => [...prev, ...selected]);
      }
      e.target.value = '';
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    if (e.clipboardData.files.length > 0) {
      const pastedFiles = Array.from(e.clipboardData.files);
      setFiles(prev => [...prev, ...pastedFiles]); 
      e.preventDefault();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => { 
      if (listaMentiuni.tasta(e)) return;
      // MODIFICARE 2: Enter trimite, Shift+Enter face linie noua (default behavior la textarea)
      if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
          void trimite(e);
      } 
  };

  const sending = useRef(false);
  const trimite = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (sending.current || (!mesajNou.trim() && files.length === 0)) return;
    sending.current = true;
    let confirmed = 0;

    stopSpeechRecognition();

    const tempText = mesajNou;
    const tempFiles = [...files];

    setLoading(true); setMesajNou(""); mesajNouRef.current = ""; setFiles([]); setShowMentions(false); setShowEmojis(false); setSpeechError("");
    committedSpeechTextRef.current = "";
    
    // Reset height la textarea
    if (inputRef.current) {
      inputRef.current.style.height = isHala ? "72px" : "auto";
      inputRef.current.style.overflowY = "hidden";
    }

    try {
      const comandaDetails = await pb.collection('comenzi').getOne<{ titlu?: string; client?: string }>(comandaId, { fields: 'titlu,client' });
      const referinta = comandaDetails.titlu || `Comanda #${comandaId.slice(0,5)}`;
      const currentUser = pb.authStore.model;
      const myName = currentUser?.name || 'Coleg';

      const clientName = comandaDetails.client || '';

      // Verificăm dacă mesajul conține @mention (whisper = privat)
      const allTags = await pb.collection('global_tags').getFullList<MentionTag>({ fields: 'nume,user_associated', requestKey: null });
      
      const mentionedUserIds = new Set<string>();
      
      for (const tag of allTags) {
        if (tempText.includes(`@${tag.nume}`)) {

          if (tag.user_associated) {
            mentionedUserIds.add(tag.user_associated);
          } else {
            console.warn('[ChatComanda] Tag fără user_associated:', tag.nume);
          }
        }
      }
      
      // Exclude user-ul curent din mențiuni
      if (currentUser?.id && mentionedUserIds.has(currentUser.id)) {

        mentionedUserIds.delete(currentUser.id);
      }
      
      const isWhisper = mentionedUserIds.size > 0;

      if (tempFiles.length === 0) {
          await pb.collection('comentarii').create({ text: tempText, comanda_id: comandaId, user_id: currentUser?.id });
          confirmed++;
          
          // Dacă e whisper (@mention), trimite DOAR la menționați, NU la toată echipa
          if (isWhisper) {

            await sendSmartNotification('comanda_mention', { titlu: referinta, client: clientName, nume_utilizator: myName, mesaj: tempText.slice(0, 100) }, Array.from(mentionedUserIds), `/comenzi/${comandaId}`);
          } else {

            // Mesaj normal → toată echipa
            await sendFromRule('chat_mesaj', { titlu: referinta, client: clientName, nume_utilizator: myName, mesaj: tempText }, { comandaId, link: `/comenzi/${comandaId}` });
          }
      } else {
          for (let i = 0; i < tempFiles.length; i++) {
              const formData = new FormData();
              if (i === 0) formData.append('text', tempText); 
              formData.append('comanda_id', comandaId);
              if (currentUser) formData.append('user_id', currentUser.id);
              formData.append('atasament', tempFiles[i]);
              
              await pb.collection('comentarii').create(formData);
              confirmed++;
          }
          
          // Pentru fișiere, trimite la toată echipa (nu e whisper)
          await sendFromRule('chat_fisiere', { titlu: referinta, client: clientName, nume_utilizator: myName }, { comandaId, link: `/comenzi/${comandaId}` });
      }

      refreshChat(true); 
      inputRef.current?.focus();
    } catch (err) {
      if (!confirmed) {
        setMesajNou(current => [tempText, current].filter(Boolean).join("\n"));
      }
      const remaining = tempFiles.slice(confirmed);
      if (remaining.length) setFiles(current => [...remaining, ...current]);
      if (confirmed) void refreshChat(true);
      const message = confirmed && !remaining.length
        ? "Mesajul a fost salvat, dar notificarea a eșuat."
        : "Trimiterea nu s-a finalizat. Verifică mesajele înainte de a reîncerca.";
      alert(message + " " + (err instanceof Error ? err.message : String(err)));
    } finally {
      sending.current = false;
      setLoading(false);
    }
  };

  const stergeComentariu = async (com: ComentariuRecord) => {
    const currentUser = pb.authStore.model;
    const isAdmin = currentUser?.roluri?.includes?.("admin");
    if (!canDeleteComentariu(com, currentUser?.id, isAdmin)) return;
    if (!confirm("Ștergi acest mesaj? Va rămâne un log în chat.")) return;

    setDeletingId(com.id);
    try {
      await pb.collection("comentarii").update(com.id, {
        sters: true,
        sters_de: currentUser?.id,
        sters_la: new Date().toISOString(),
        text: "",
        atasament: "",
      });
      await refreshChat(false, true);
    } catch (err) {
      alert("Nu s-a putut șterge mesajul: " + (err instanceof Error ? err.message : String(err)));
    } finally {
      setDeletingId(null);
    }
  };

  const renderMessageWithMentions = (text: string) => { if (!text) return null; const parts = text.split(/(@\w+(?: \w+)?)/g); return parts.map((part, idx) => { if (part.startsWith('@')) { return <span key={idx} className="text-indigo-600 font-bold bg-indigo-50 px-1 rounded">{part}</span>; } return part; }); };

  /** Preferă tag-uri persoană (pentru whisper), apoi useri după nume */
  const mentionOptions = (() => {
    const q = mentionQuery.toLowerCase();
    const fromTags = personTags
      .filter((t) => t.nume?.toLowerCase().includes(q))
      .map((t) => ({ key: `tag-${t.nume}`, label: t.nume, sub: 'tag' }));
    const tagNames = new Set(fromTags.map((t) => t.label.toLowerCase()));
    const fromUsers = users
      .filter((u) => {
        const name = (u.name || '').toLowerCase();
        return name.includes(q) && !tagNames.has(name);
      })
      .map((u) => ({
        key: u.id,
        label: u.name || u.id,
        sub: '',
      }));
    return [...fromTags, ...fromUsers].slice(0, 12);
  })();
  const listaMentiuni = useListaMentiuni(showMentions, mentionOptions.map(o => o.label), mentionQuery, insertMention, () => setShowMentions(false));

  return (
    <div
      className={`flex flex-col bg-slate-50 relative outline-none ${
        isHala
          ? "h-[calc(100dvh-11.5rem)] min-h-[380px] max-h-[780px] rounded-2xl border border-slate-200"
          : "h-[500px] rounded-lg border border-slate-200"
      }`}
      onPaste={handlePaste}
      tabIndex={0}
    >
      <div
        ref={containerRef}
        className={`flex-1 overflow-y-auto scroll-smooth ${isHala ? "p-3 space-y-3" : "p-4 space-y-4"}`}
      >
        {comentarii.length === 0 && (
          <div className={`text-center text-slate-400 mt-10 ${isHala ? 'text-base' : 'text-sm'}`}>
            Nu există discuții. Începe tu!
            <br />
            <span className="opacity-75 text-sm">
              Folosește @ pentru mențiuni{isHala ? ', camera pentru poze' : ' și Ctrl+V pentru poze'}
            </span>
          </div>
        )}
        {comentarii.map((com) => {
          const currentUser = pb.authStore.model;
          const isAdmin = currentUser?.roluri?.includes?.("admin");
          const isMe = currentUser?.id === com.user_id;
          const userNume = getComentariuUserName(com.expand?.user_id, "Necunoscut");
          const canDelete = canDeleteComentariu(com, currentUser?.id, isAdmin);

          if (com.sters) {
            return (
              <div key={com.id} className="flex justify-center px-2">
                <div
                  className={`max-w-[95%] rounded-xl border border-dashed border-slate-300 bg-slate-100/90 text-slate-500 italic text-center ${
                    isHala ? "px-4 py-3 text-sm" : "px-3 py-2 text-xs"
                  }`}
                >
                  {buildComentariuStergereMesaj(com)}
                </div>
              </div>
            );
          }

          return (
            <div key={com.id} className={`group flex flex-col ${isMe ? "items-end" : "items-start"}`}>
              <div className={`relative max-w-[90%] rounded-xl p-3 shadow-sm ${isMe ? "bg-indigo-100 text-slate-800" : "bg-white border border-slate-200"}`}>
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => stergeComentariu(com)}
                    disabled={deletingId === com.id}
                    className={`absolute -top-2 ${isMe ? "-left-2" : "-right-2"} rounded-full border border-slate-200 bg-white text-slate-400 shadow-sm hover:text-red-600 hover:border-red-200 transition disabled:opacity-50 ${
                      isHala ? "p-2 opacity-100" : "p-1.5 opacity-0 group-hover:opacity-100"
                    }`}
                    title="Șterge mesajul"
                  >
                    <Trash2 size={isHala ? 16 : 14} />
                  </button>
                )}
                <span className={`font-bold text-slate-500 block mb-1 ${isHala ? 'text-sm' : 'text-xs'}`}>
                  {userNume} • {new Date(com.created || "").toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
                {com.text && (
                  <p className={`whitespace-pre-wrap ${isHala ? 'text-base' : 'text-sm'}`}>
                    {renderMessageWithMentions(com.text)}
                  </p>
                )}
                {com.atasament && (
                  <div className="mt-2">
                    {com.atasament.match(/\.(jpg|jpeg|png|gif|webp)$/i) ? (
                      <Image unoptimized width={256} height={256} style={{ width: "auto", height: "auto" }}
                        src={pb.files.getUrl(com, com.atasament)}
                        alt="Atasament"
                        className={`rounded-md object-cover cursor-pointer hover:opacity-90 border border-slate-300 ${isHala ? 'max-h-64' : 'max-h-48'}`}
                        onClick={() => com.atasament && window.open(pb.files.getUrl(com, com.atasament), '_blank')}
                      />
                    ) : (
                      <a
                        href={pb.files.getUrl(com, com.atasament)}
                        target="_blank"
                        className="flex items-center gap-2 text-indigo-600 hover:underline bg-indigo-50 p-2 rounded border border-indigo-100"
                      >
                        <Paperclip size={14}/>Descarcă fișier
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {showMentions && mentionOptions.length > 0 && (
        <div role="listbox" aria-label="Colegi" className={`absolute bottom-20 left-3 right-3 sm:right-auto bg-white border border-slate-300 shadow-xl rounded-xl max-h-56 overflow-y-auto z-50 ${isHala ? 'sm:w-80' : 'sm:w-64'}`}>
          <div className={`font-bold text-slate-400 bg-slate-50 p-2 border-b ${isHala ? 'text-sm' : 'text-xs'}`}>
            Menționează pe...
          </div>
          {mentionOptions.map((opt, i) => (
            <div
              key={opt.key} ref={laVedere(i === listaMentiuni.activ)} role="option" aria-selected={i === listaMentiuni.activ}
              className={`${i === listaMentiuni.activ ? 'bg-indigo-50 ' : ''}hover:bg-indigo-50 cursor-pointer flex items-center gap-2 text-slate-700 ${isHala ? 'p-3 text-base' : 'p-2 text-sm'}`}
              onClick={() => insertMention(opt.label)}
            >
              <div className={`rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 font-bold ${isHala ? 'w-9 h-9 text-sm' : 'w-6 h-6 text-xs'}`}>
                {(opt.label?.[0] || 'U').toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="font-semibold truncate">{opt.label}</div>
                {opt.sub && opt.sub !== 'tag' && (
                  <div className="text-xs text-slate-400 truncate">{opt.sub}</div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      {showEmojis && (
        <div className="absolute bottom-20 right-4 bg-white border border-slate-300 shadow-xl rounded-lg p-2 z-50 grid grid-cols-4 gap-2 w-48 animate-in zoom-in-95 duration-100">
          {COMMON_EMOJIS.map((emoji) => (
            <button key={emoji} onClick={() => addEmoji(emoji)} className="text-xl hover:bg-slate-100 p-1 rounded transition">
              {emoji}
            </button>
          ))}
        </div>
      )}

      <div
        ref={composerRef}
        className={`bg-white border-t border-slate-200 rounded-b-lg relative ${isHala ? "p-3" : "p-3"}`}
      >
        {files.length > 0 && (
          <div className="flex flex-col gap-1 mb-2 bg-indigo-50 p-2 rounded border border-indigo-100 animate-in slide-in-from-bottom-2">
            <div className="flex justify-between items-center">
              <span className={`font-bold text-indigo-700 ${isHala ? "text-sm" : "text-xs"}`}>
                Atașamente ({files.length}):
              </span>
              <button onClick={() => setFiles([])} className="text-red-500 hover:text-red-700 text-xs font-bold px-2">
                Șterge Tot
              </button>
            </div>
            <div className="flex flex-wrap gap-2 max-h-20 overflow-y-auto">
              {files.map((f, i) => (
                <span key={i} className="text-[11px] bg-white px-2 py-1 rounded border truncate max-w-[150px]">
                  {f.name}
                </span>
              ))}
            </div>
          </div>
        )}

        <input type="file" multiple accept="image/*,.pdf,.doc,.docx" ref={fileInputRef} className="hidden" onChange={handleFileSelect} />
        <input
          type="file"
          accept="image/*"
          capture="environment"
          ref={cameraInputRef}
          className="hidden"
          onChange={handleFileSelect}
        />

        <form onSubmit={trimite} className={`flex gap-2 items-end ${isHala ? "flex-col" : "flex-wrap md:flex-nowrap"}`}>
          <div className={`flex gap-1 ${isHala ? "w-full justify-start" : "mb-2"}`}>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className={`text-slate-500 hover:text-indigo-600 transition ${isHala ? "p-2.5 text-xl" : "p-2"}`}
              title="Atașează fișier / poză"
            >
              <Paperclip size={isHala ? 22 : 18}/>
            </button>
            {isHala && (
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="text-slate-500 hover:text-indigo-600 p-2.5 text-xl transition"
                title="Fă o poză"
              >
                <Camera size={22}/>
              </button>
            )}
            {isHala && speechSupported && (
              <button
                type="button"
                onClick={toggleSpeechRecognition}
                className={`p-2.5 rounded-xl transition flex items-center gap-1.5 font-bold text-sm ${
                  isListening
                    ? "bg-red-600 text-white animate-pulse"
                    : "text-slate-500 hover:text-red-600 hover:bg-red-50"
                }`}
                title={isListening ? "Oprește înregistrarea" : "Dictează mesaj (română)"}
              >
                {isListening ? <MicOff size={20} /> : <Mic size={20} />}
                <span>{isListening ? "STOP" : "REC"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowEmojis(!showEmojis)}
              className={`text-slate-500 hover:text-yellow-500 transition ${isHala ? "p-2.5 text-xl" : "p-2"} ${showEmojis ? "text-yellow-500" : ""}`}
              title="Adaugă emoji"
            >
              <Smile size={isHala ? 22 : 18}/>
            </button>
          </div>

          {isHala && (isListening || speechError) && (
            <div
              className={`w-full text-sm rounded-xl px-3 py-2 ${
                speechError
                  ? "bg-amber-50 text-amber-800 border border-amber-200"
                  : "bg-red-50 text-red-700 border border-red-200"
              }`}
            >
              {speechError || "Ascult... Vorbește clar. Apasă STOP când termini, verifică textul, apoi Trimite."}
            </div>
          )}

          <textarea
            ref={inputRef}
            className={`flex-1 w-full border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none ${
              isHala
                ? "shape-square p-2.5 text-base min-h-[72px] max-h-[36vh] resize-y overflow-y-auto"
                : "rounded-xl p-2 text-sm min-h-[40px] min-w-[150px] resize-none overflow-hidden max-h-[150px]"
            } ${isListening ? "border-red-400 ring-2 ring-red-200" : ""}`}
            rows={isHala ? 3 : 1}
            style={isHala ? { minHeight: 72, resize: "vertical" } : undefined}
            placeholder={
              isListening
                ? "Ascult... vorbește acum"
                : isHala
                  ? "Scrie mesaj, dictează (REC) sau atașează o poză..."
                  : "Scrie mesaj... (Shift+Enter pentru rând nou)"
            }
            value={mesajNou}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
          />

          {isHala && (
            <div
              role="separator"
              aria-orientation="horizontal"
              aria-label="Redimensionează câmpul de mesaj"
              title="Trage pentru a redimensiona"
              onPointerDown={onHalaResizeHandlePointerDown}
              className="w-full h-4 -mt-1 flex items-center justify-center cursor-ns-resize touch-none select-none text-slate-400 active:text-slate-600"
            >
              <span className="block w-12 h-1 rounded-full bg-slate-300" />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className={`bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition font-bold disabled:opacity-50 w-full ${
              isHala ? "px-4 py-3 text-base" : "px-4 py-2 text-sm md:w-auto mb-[1px]"
            }`}
          >
            {loading ? '...' : 'Trimite'}
          </button>
        </form>
      </div>
    </div>
  );
}
