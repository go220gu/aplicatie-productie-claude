"use client";
import { useNotificationPermission, refreshNotificationPermission } from "@/hooks/useNotificationPermission";

import { useNotificationCenter } from './NotificationCenterProvider';
import NotificationCenterBell from './NotificationCenterBell';
import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import pb from "@/lib/pocketbase";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/context/LanguageContext";
import { isFCMConfigured, getFCMTokenAndRegister, setupForegroundMessaging } from "@/lib/firebase-client";
import { machineAlertInfo } from "@/lib/machineAlerts";

type BellNotification = {
  id: string; user_id: string; created: string; text: string; citit: boolean; link?: string; comanda?: string;
};

interface NotificariBellProps {
  placement?: 'top' | 'bottom';
}

function LegacyNotificariBell() {
  const { t } = useLanguage();
  const [notificari, setNotificari] = useState<BellNotification[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const permStatus = useNotificationPermission();
  const [soundMuted, setSoundMuted] = useState(() => { 
    if (typeof window === 'undefined') return false; 
    return localStorage.getItem('notif_sound_muted') === '1'; 
  });
  
  const [activeTab, setActiveTab] = useState<'unread' | 'history'>('unread');
  const [orderMetadata, setOrderMetadata] = useState<Record<string, { id: string; client_nume?: string }>>({});
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [pushTestLoading, setPushTestLoading] = useState(false);
  const [pushTestResult, setPushTestResult] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [showSettings, setShowSettings] = useState(false);

  const latestIdRef = useRef<string | null>(null);
  const router = useRouter();

  const dropdownRef = useRef<HTMLDivElement>(null);
  const [myId, setMyId] = useState<string | null>(pb.authStore.model?.id || null);

  // Ascultă pentru schimbări în authStore
  useEffect(() => {
    const updateUser = () => {
      const newId = pb.authStore.model?.id || null;
      console.log('[NotificariBell] User ID updated:', newId);
      setMyId(newId);
    };
    
    // Initial set
    updateUser();
    
    // Listen pentru schimbări
    const unsubscribe = pb.authStore.onChange(() => {
      console.log('[NotificariBell] AuthStore changed, updating user...');
      updateUser();
    });
    
    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, []);

  // Click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && event.target instanceof Node && !dropdownRef.current.contains(event.target)) {
        setShowDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [dropdownRef]);

  // FCM Foreground Handler
  useEffect(() => {
    if (isFCMConfigured() && permStatus === 'granted') {
      console.log('[NotificariBell] Activez FCM foreground messaging...');
      setupForegroundMessaging();
    }
  }, [permStatus]);

  const playNotificationSound = useCallback(() => {
      if (soundMuted) return;
      try {
          const ctx = new (window.AudioContext || (window as Window & { webkitAudioContext?: typeof window.AudioContext }).webkitAudioContext)();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.connect(gain); gain.connect(ctx.destination);
          osc.type = 'sine'; osc.frequency.setValueAtTime(800, ctx.currentTime);
          osc.frequency.exponentialRampToValueAtTime(400, ctx.currentTime + 0.15);
          gain.gain.setValueAtTime(0.08, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
          osc.start(ctx.currentTime); osc.stop(ctx.currentTime + 0.2);
      } catch {}
  }, [soundMuted]);

  const toggleSoundMuted = () => {
      const newVal = !soundMuted;
      setSoundMuted(newVal);
      if (typeof window !== 'undefined') localStorage.setItem('notif_sound_muted', newVal ? '1' : '0');
  };

  // Fetch notificări
  const fetchNotificari = useCallback(() => {
      if (!myId) {
        console.log('[NotificariBell] fetchNotificari: myId is null, skipping');
        return;
      }
      console.log('[NotificariBell] Fetching notifications for user:', myId);
      return pb.collection('notificari').getFullList<BellNotification>({ sort: '-created', filter: `user_id="${myId}"`, expand: 'comanda' }).then(async items => {
          console.log('[NotificariBell] Fetched', items.length, 'notifications');
          setNotificari(items.filter((item) => !machineAlertInfo(item.link)));
          latestIdRef.current = items[0]?.id || null;
          const ids = items.flatMap(n => n.comanda ? [n.comanda] : []);
          if (ids.length) {
              const comList = await pb.collection('comenzi').getList(1, ids.length, { filter: ids.map((id: string) => `id="${id}"`).join('||') });
              const meta: typeof orderMetadata = {};
              comList.items.forEach(c => { meta[c.id] = c; });
              setOrderMetadata(meta);
          }
      }).catch(console.error);
  }, [myId]);

  useEffect(() => { fetchNotificari(); }, [fetchNotificari]);

  // Realtime
  useEffect(() => {
      if (!myId) return;
      let active = true;
      let unsub: (() => void) | undefined;
      pb.collection('notificari').subscribe<BellNotification>('*', (e) => {
          if (!active) return;
          // These require the explicit blocking Confirm action, never "mark all read".
          if (machineAlertInfo(e.record.link)) return;
          if (e.action === 'create' && e.record.user_id === myId) {
              setNotificari((prev) => [e.record, ...prev]);
              latestIdRef.current = e.record.id;
              playNotificationSound();
              if (e.record.comanda) {
                  pb.collection('comenzi').getOne(e.record.comanda).then((c) => {
                      if (active) setOrderMetadata((prev) => ({ ...prev, [c.id]: c }));
                  }).catch(() => {});
              }
          }
          if (e.action === 'update') setNotificari((prev) => prev.map((n) => n.id === e.record.id ? { ...n, ...e.record } : n));
          if (e.action === 'delete') setNotificari((prev) => prev.filter((n) => n.id !== e.record.id));
      }).then(stop => {
          if (active) unsub = stop;
          else return stop();
      }).catch(console.error);
      return () => {
          active = false;
          void Promise.resolve(unsub?.()).catch(console.error);
      };
  }, [myId, playNotificationSound]);

  // Grupeaza notificări
  const groupedNotificari = useMemo(() => {
      const filtered = activeTab === 'unread' ? notificari.filter((n) => !n.citit) : notificari.filter((n) => n.citit);
      const groups: Record<string, BellNotification[]> = {};
      filtered.forEach((n) => {
          let groupKey = 'Altele';
          if (n.comanda && orderMetadata[n.comanda]) {
              const ord = orderMetadata[n.comanda];
              groupKey = `Comanda #${ord.id.slice(-6)} - ${ord.client_nume || 'Client'}`;
          }
          if (!groups[groupKey]) groups[groupKey] = [];
          groups[groupKey].push(n);
      });
      return groups;
  }, [notificari, activeTab, orderMetadata]);


  const handleRequestPermission = async () => {
      try {
        const res = await (Notification.requestPermission?.() ?? Promise.resolve(Notification.permission));
        refreshNotificationPermission();
        if (res === "granted") {
          if (isFCMConfigured() && myId) {
            try {
              await getFCMTokenAndRegister(myId);
              setPushTestResult({ type: 'success', text: "Notificări activate." });
            } catch (e) {
              console.warn("FCM register:", e);
              setPushTestResult({ type: 'success', text: "Notificări activate." });
            }
          }
        }
      } catch (e) {
        console.error("Permisiune notificări:", e);
      }
  };

  const handleMarkAllRead = async () => {
      const unread = notificari.filter(n => !n.citit);
      if(unread.length === 0) return;
      setNotificari(prev => prev.map(n => ({ ...n, citit: true })));
      try { await Promise.all(unread.map(n => pb.collection('notificari').update(n.id, { citit: true }))); } catch { fetchNotificari(); }
  };

  const handleDeleteHistory = async () => {
      if(!confirm("Ștergi tot istoricul?")) return;
      const readItems = notificari.filter(n => n.citit);
      setNotificari(prev => prev.filter(n => !n.citit));
      try { await Promise.all(readItems.map(n => pb.collection('notificari').delete(n.id))); } catch { fetchNotificari(); }
  };

  const markOneRead = async (e: React.MouseEvent, id: string) => {
      e.stopPropagation();
      setNotificari(prev => prev.map(n => n.id === id ? { ...n, citit: true } : n));
      try { await pb.collection('notificari').update(id, { citit: true }); } catch { fetchNotificari(); }
  };

  const toggleAllGroups = (expand: boolean) => {
      const nextState: Record<string, boolean> = {};
      Object.keys(groupedNotificari).forEach(k => nextState[k] = expand);
      setExpandedGroups(nextState);
  };

  const handleTestPush = async () => {
    setPushTestResult({ type: 'info', text: 'Se trimite...' });
    setPushTestLoading(true);
    try {
      const res = await fetch('/api/push-send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + pb.authStore.token },
        body: JSON.stringify({
          notifications: [{ userId: myId, text: "📲 Test notificare push – funcționează!", link: "/" }]
        })
      });
      const data = await res.json();
      if (res.ok && data.sent > 0) {
        setPushTestResult({ type: 'success', text: `✅ Trimis cu succes la ${data.sent} dispozitiv(e)!` });
      } else {
        setPushTestResult({ type: 'error', text: data.error || 'Eroare la trimitere' });
      }
    } catch (e) {
      setPushTestResult({ type: 'error', text: e instanceof Error ? e.message : String(e) });
    }
    setPushTestLoading(false);
  };

  const unreadCount = notificari.filter(n => !n.citit).length;
  const dropdownClasses = "bottom-16 right-0 origin-bottom-right max-h-[80vh] w-[90vw] md:w-[450px]";

  if (!myId) return null;

  return (
    <div className="relative" ref={dropdownRef}>
      <button 
          onClick={() => setShowDropdown(!showDropdown)} 
          className={`w-12 h-12 flex items-center justify-center transition-all rounded-full hover:scale-110 ${showDropdown ? 'text-blue-600 bg-blue-50' : 'text-slate-500 hover:text-blue-600 hover:bg-slate-50'}`}
      >
        <span className="ui-bell-icon text-2xl">🔔</span>
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 bg-gradient-to-br from-red-500 to-red-600 text-white text-[10px] font-bold min-w-[20px] h-5 px-1 flex items-center justify-center rounded-full animate-pulse border-2 border-white shadow-lg">
            {unreadCount}
          </span>
        )}
      </button>

      {showDropdown && (
        <div className={`fixed md:absolute ${dropdownClasses} bg-white/95 backdrop-blur-xl rounded-2xl shadow-[0_20px_60px_-15px_rgba(0,0,0,0.3)] border border-slate-200/60 z-[9999] overflow-hidden text-slate-800 flex flex-col animate-in fade-in zoom-in-95 duration-200 mb-2 mr-2`}>
          {/* HEADER MINIMALIST */}
          <div className="bg-gradient-to-b from-white to-slate-50/50 border-b border-slate-100 shrink-0 z-10">
            <div className="px-4 py-3 flex justify-between items-center gap-3">
                {/* TABS */}
                <div className="flex bg-slate-100/80 rounded-full p-1 gap-1 shadow-inner">
                    <button onClick={() => setActiveTab('unread')} className={`text-[11px] font-bold px-4 py-1.5 rounded-full transition-all ${activeTab === 'unread' ? 'bg-white text-blue-600 shadow-sm scale-105' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'}`}>
                      {t('unread_tab')} {unreadCount > 0 && <span className="ml-1 bg-red-500 text-white px-1.5 py-0.5 rounded-full text-[9px] font-bold">{unreadCount}</span>}
                    </button>
                    <button onClick={() => setActiveTab('history')} className={`text-[11px] font-bold px-4 py-1.5 rounded-full transition-all ${activeTab === 'history' ? 'bg-white text-slate-700 shadow-sm scale-105' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'}`}>
                      {t('history')}
                    </button>
                </div>
                
                {/* ICONIȚE */}
                <div className="flex items-center gap-1.5">
                    <button type="button" onClick={toggleSoundMuted} className={`w-8 h-8 flex items-center justify-center rounded-full transition-all text-sm hover:scale-110 ${soundMuted ? 'bg-slate-100 text-slate-400 hover:bg-slate-200' : 'bg-amber-50 text-amber-600 hover:bg-amber-100'}`} title={soundMuted ? 'Activează sunet' : 'Dezactivează sunet'}>
                        {soundMuted ? '🔇' : '🔔'}
                    </button>
                    <div className="relative">
                        <button 
                            type="button" 
                            onClick={(e) => { e.stopPropagation(); setShowSettings(!showSettings); }} 
                            className={`w-8 h-8 flex items-center justify-center rounded-full transition-all text-sm hover:scale-110 ${showSettings ? 'bg-blue-500 text-white shadow-lg' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                            title="Settings"
                        >
                            🔧
                        </button>
                        {showSettings && (
                            <div className="absolute right-0 top-full mt-2 bg-white rounded-xl shadow-2xl border border-slate-200 p-3 w-72 z-50 animate-in fade-in zoom-in-95 duration-150" onClick={(e) => e.stopPropagation()}>
                                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-3 px-1">Setări notificări</div>
                                <div className="space-y-2">
                                    <button type="button" onClick={handleRequestPermission} className={`w-full text-xs font-bold py-2.5 px-3 rounded-lg flex items-center justify-center gap-2 transition-all ${permStatus === 'granted' ? 'bg-green-50 text-green-700 border border-green-200 cursor-default' : 'bg-gradient-to-r from-blue-600 to-blue-500 text-white hover:from-blue-700 hover:to-blue-600 shadow-md hover:shadow-lg'}`}>
                                        <span className="text-base">{permStatus === 'granted' ? '✅' : '🔔'}</span>
                                        {permStatus === 'granted' ? 'Notificări active' : 'Permite notificări'}
                                    </button>
                                    <button disabled={pushTestLoading || !myId} onClick={handleTestPush} className="w-full bg-purple-50 hover:bg-purple-100 text-purple-700 text-xs font-bold py-2.5 px-3 rounded-lg border border-purple-200 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 hover:shadow-md">
                                        <span className="text-base">📲</span>
                                        Test push
                                    </button>
                                    
                                    <div className="border-t border-slate-200 pt-2 mt-1">
                                        <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-2 px-1">Debug</div>
                                        <div className="grid grid-cols-2 gap-1.5">
                                            <button
                                                onClick={async () => {
                                                  setPushTestResult({ type: 'info', text: '📋 Listez tokenuri...' });
                                                  setPushTestLoading(true);
                                                  try {
                                                    const res = await fetch('/api/fcm-tokens-manage', {
                                                      method: 'POST',
                                                      headers: { 'Content-Type': 'application/json' },
                                                      body: JSON.stringify({ action: 'list', userId: myId })
                                                    });
                                                    const data = await res.json();
                                                    if (data.ok) {
                                                      setPushTestResult({ 
                                                        type: data.tokensCount > 1 ? 'info' : 'success', 
                                                        text: `📋 ${data.tokensCount} token(uri) FCM\n\n` + data.tokens.map((t: { preview: string }, i: number) => `${i + 1}. ${t.preview}`).join('\n') + (data.tokensCount > 1 ? '\n\n⚠️ Duplicate! Apasă 🗑️' : '')
                                                      });
                                                    } else {
                                                      setPushTestResult({ type: 'error', text: '❌ ' + data.error });
                                                    }
                                                  } catch (err) {
                                                    setPushTestResult({ type: 'error', text: '❌ ' + (err instanceof Error ? err.message : String(err)) });
                                                  }
                                                  setPushTestLoading(false);
                                                }}
                                                disabled={pushTestLoading || !myId}
                                                className="bg-cyan-50 hover:bg-cyan-100 text-cyan-700 text-[10px] font-bold py-1.5 rounded border border-cyan-200 transition disabled:opacity-50"
                                            >
                                                📋 Tokens
                                            </button>
                                            <button
                                                onClick={async () => {
                                                  if (!confirm('Ștergi TOATE tokenurile FCM?\n\nDupă asta trebuie să apeși din nou Permite notificări.')) return;
                                                  setPushTestResult({ type: 'info', text: '🗑️ Șterg...' });
                                                  setPushTestLoading(true);
                                                  try {
                                                    const res = await fetch('/api/fcm-tokens-manage', {
                                                      method: 'POST',
                                                      headers: { 'Content-Type': 'application/json' },
                                                      body: JSON.stringify({ action: 'delete', userId: myId })
                                                    });
                                                    const data = await res.json();
                                                    if (data.ok) {
                                                      setPushTestResult({ type: 'success', text: '✅ Tokenuri șterse!\n\nApasă "Permite notificări" din nou.' });
                                                    } else {
                                                      setPushTestResult({ type: 'error', text: '❌ ' + data.error });
                                                    }
                                                  } catch (err) {
                                                    setPushTestResult({ type: 'error', text: '❌ ' + (err instanceof Error ? err.message : String(err)) });
                                                  }
                                                  setPushTestLoading(false);
                                                }}
                                                disabled={pushTestLoading || !myId}
                                                className="bg-red-50 hover:bg-red-100 text-red-700 text-[10px] font-bold py-1.5 rounded border border-red-200 transition disabled:opacity-50"
                                            >
                                                🗑️ Reset
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
            
            {/* REZULTATE TEST - în afara settings dropdown */}
            {pushTestResult && (
              <div className="px-4 pb-3">
                <div className={`px-3 py-2.5 rounded-xl text-xs border shadow-sm ${pushTestResult.type === 'success' ? 'bg-green-50 border-green-200 text-green-800' : pushTestResult.type === 'error' ? 'bg-red-50 border-red-200 text-red-800' : 'bg-blue-50 border-blue-200 text-blue-800'}`}>
                  <p className="whitespace-pre-wrap break-words leading-relaxed font-medium">{pushTestResult.text}</p>
                  <button type="button" onClick={() => setPushTestResult(null)} className="mt-2 text-[10px] font-bold px-2 py-1 bg-white/50 hover:bg-white rounded-full transition-all border border-current/20">Închide</button>
                </div>
              </div>
            )}
            {/* ACȚIUNI - MINIMALIST */}
            <div className="px-4 pb-3">
                {activeTab === 'unread' ? (
                     <div className="flex gap-2 items-center justify-between">
                        <button onClick={handleMarkAllRead} className="flex-1 bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white text-[11px] font-bold px-4 py-2 rounded-full transition-all shadow-md hover:shadow-lg hover:scale-[1.02] flex items-center justify-center gap-1.5">
                            <span className="text-sm">✓</span>
                            {t('mark_all_read')}
                        </button>
                        <button onClick={() => toggleAllGroups(true)} className="w-7 h-7 flex items-center justify-center bg-white border border-slate-200 hover:border-blue-300 hover:bg-blue-50 rounded-full text-[10px] transition-all shadow-sm hover:shadow hover:scale-110" title="Extinde tot">➕</button>
                        <button onClick={() => toggleAllGroups(false)} className="w-7 h-7 flex items-center justify-center bg-white border border-slate-200 hover:border-blue-300 hover:bg-blue-50 rounded-full text-[10px] transition-all shadow-sm hover:shadow hover:scale-110" title="Strânge tot">➖</button>
                     </div>
                ) : (
                    <button onClick={handleDeleteHistory} className="w-full bg-gradient-to-r from-red-500 to-red-600 hover:from-red-600 hover:to-red-700 text-white text-[11px] font-bold px-4 py-2 rounded-full transition-all shadow-md hover:shadow-lg hover:scale-[1.02] flex items-center justify-center gap-1.5">
                        <span className="text-sm">🗑️</span>
                        Șterge istoric
                    </button>
                )}
            </div>
          </div>
          
          {/* LISTA NOTIFICĂRI - MODERN: înălțime maximă + scroll vertical */}
          <div className="flex-1 min-h-0 overflow-y-auto max-h-[70vh] bg-gradient-to-b from-slate-50 to-slate-100/50 p-3 space-y-2.5">
            {Object.keys(groupedNotificari).length === 0 ? (
              <div className="p-12 text-center text-slate-400 flex flex-col items-center gap-3 h-full justify-center">
                <span className="text-5xl opacity-20">{activeTab === 'unread' ? '🎉' : '📭'}</span>
                <p className="text-sm font-medium">{activeTab === 'unread' ? 'Totul citit!' : 'Istoric gol'}</p>
              </div>
            ) : (
                Object.entries(groupedNotificari).map(([groupKey, items]) => {
                    const uniqueKey = `${groupKey}-${items.map((n) => n.id).join('-')}`;
                    const isExpanded = expandedGroups[groupKey] ?? true;
                    return (
                    <div key={uniqueKey} className="bg-white rounded-xl shadow-sm border border-slate-200/80 overflow-hidden shrink-0 hover:shadow-md transition-shadow">
                        <div 
                            className="bg-gradient-to-r from-slate-50 to-white px-4 py-2.5 border-b border-slate-100 flex justify-between items-center cursor-pointer hover:from-blue-50 hover:to-blue-50/50 transition-all group" 
                            onClick={() => setExpandedGroups(prev => ({...prev, [groupKey]: !(prev[groupKey] ?? true)}))}
                        >
                            <span className="text-xs font-bold text-slate-700 truncate max-w-[240px] group-hover:text-blue-600 transition-colors" title={groupKey}>{groupKey}</span>
                            <div className="flex items-center gap-2.5">
                              {items.length > 1 && (
                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-orange-100 text-orange-700 border border-orange-200 font-bold shadow-sm">{items.length}</span>
                              )}
                              <span className={`text-xs text-slate-400 group-hover:text-blue-500 transition-all ${isExpanded ? 'rotate-90' : ''}`}>▶</span>
                            </div>
                        </div>
                        {isExpanded && (
                            <div className="divide-y divide-slate-100/50">
                                {items.map((n, idx: number) => (
                                    <div 
                                        key={`${n.id}-${idx}`} 
                                        onClick={() => { if(n.link) { router.push(n.link); setShowDropdown(false); } }} 
                                        className={`relative p-4 cursor-pointer transition-all hover:bg-blue-50/80 group flex gap-3 items-start ${n.citit ? 'opacity-60' : 'bg-blue-50/30 border-l-[3px] border-l-blue-500'}`}
                                    >
                                        <div className="flex-1 min-w-0">
                                          <p className="text-[13px] text-slate-700 leading-relaxed break-words font-medium">{n.text}</p>
                                          <p className="text-[10px] text-slate-400 mt-1.5 font-medium">{new Date(n.created).toLocaleString('ro-RO', { month:'short', day:'numeric', hour: '2-digit', minute:'2-digit' })}</p>
                                        </div>
                                        {!n.citit && activeTab === 'unread' && (
                                          <button 
                                              onClick={(e) => markOneRead(e, n.id)} 
                                              className="mt-0.5 shrink-0 w-7 h-7 rounded-full border-2 border-slate-200 text-slate-300 hover:bg-green-500 hover:text-white hover:border-green-500 flex items-center justify-center transition-all shadow-sm hover:shadow-md hover:scale-110 bg-white" 
                                              title="Marchează ca citit"
                                          >
                                              <span className="text-sm font-bold">✓</span>
                                          </button>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                ); })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const NotificariBell: React.FC<NotificariBellProps> = () => {
  const center = useNotificationCenter();
  if (!center.loaded) return null;
  return center.enabled || center.error ? <NotificationCenterBell/> : <LegacyNotificariBell/>;
};

export default NotificariBell;
