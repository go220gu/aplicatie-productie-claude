"use client";
import {createContext,useCallback,useContext,useEffect,useRef,useState,type ReactNode} from 'react';
import {useAuth} from '@/context/AuthProvider';
import {centerRequest,flushNotificationEvents,setCenterActive,cachedCenterActive,localNotificationSummary,syncNativeDevice} from '@/lib/notificationClient';
import pb from '@/lib/pocketbase';
import {createNotificationSync,NOTIFICATION_RECONCILE_MS} from '@/lib/notificationSync';
import {machineAlertInfo} from '@/lib/machineAlerts';
import type {InboxNotification as Note} from '@/lib/notificationInbox';
type State={enabled:boolean;loaded:boolean;inbox:Note[];error:string;publicKey:string;pushConfigured:boolean;queued:{pending:number;failed:number};refresh:()=>Promise<void>};
const Context=createContext<State>({enabled:false,loaded:false,inbox:[],error:'',publicKey:'',pushConfigured:false,queued:{pending:0,failed:0},refresh:async()=>{}});
export const useNotificationCenter=()=>useContext(Context);
export default function NotificationCenterProvider({children,serverEnabled=false}:{children:ReactNode;serverEnabled?:boolean}){
  const {user}=useAuth(),actor=String(user?.id||''),[state,setState]=useState<Omit<State,'refresh'> & {actor:string}>({enabled:false,loaded:false,inbox:[],error:'',publicKey:'',pushConfigured:false,queued:{pending:0,failed:0},actor:''} as Omit<State,'refresh'> & {actor:string}),audio=useRef<AudioContext|null>(null),seen=useRef<Set<string>|null>(null),generation=useRef(0);
  const invalidate = useCallback(() => { generation.current++; }, []);
  const sync = useRef<ReturnType<typeof createNotificationSync> | null>(null);
  const readSnapshot = useCallback(async (isCurrent: () => boolean) => {
    const issued = ++generation.current;
    const current = () => isCurrent() && issued === generation.current && pb.authStore.record?.id === actor;
    try {
      const data = await centerRequest();
      if (!current()) return;
      setCenterActive(!!data.enabled);
      const inbox = (data.inbox || []).filter((n: Note) => !machineAlertInfo(n.link));
      const queued = await localNotificationSummary();
      if (!current()) return;
      if (seen.current && document.visibilityState === 'visible' && inbox.some((n: Note) => !n.citit && n.sound && (!n.push || !localStorage.getItem('notification-device')) && !seen.current!.has(n.id)) && localStorage.getItem('notif_sound_muted') !== '1') {
        try {
          const ctx = audio.current;
          if (ctx?.state === 'running') {
            const osc = ctx.createOscillator(), gain = ctx.createGain();
            osc.connect(gain); gain.connect(ctx.destination); osc.frequency.value = 880;
            gain.gain.setValueAtTime(.18, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(.001, ctx.currentTime + .4);
            osc.start(); osc.stop(ctx.currentTime + .4);
          }
        } catch { /* Browser or user may prevent sound. */ }
      }
      seen.current = new Set(inbox.map((n: Note) => n.id));
      setState({enabled: !!data.enabled, loaded: true, inbox, error: '', publicKey: data.publicKey || '', pushConfigured: !!data.pushConfigured, queued, actor});
      await flushNotificationEvents();
      if (!current()) return;
      if (data.enabled && data.pushConfigured) {
        try {
          const warning = await syncNativeDevice(data.publicKey);
          if (warning && current()) setState(s => ({...s, error: warning}));
        } catch { /* Keep the native subscription; the next reconciliation retries. */ }
      }
      return {enabled: !!data.enabled, paused: !!data.paused, cronHealthy: data.cronHealthy === true};
    } catch (e) {
      if (current()) setState(s => ({...s, actor, enabled: cachedCenterActive(), loaded: true, error: (e as Error).message}));
    }
  }, [actor]);
  const refresh = useCallback(() => sync.current?.refresh() || Promise.resolve(), []);
  useEffect(() => {
    if (!actor) return;
    if (serverEnabled) setCenterActive(true);
    seen.current = null;
    let alive = true, debounce: ReturnType<typeof setTimeout> | undefined;
    const worker = createNotificationSync({
      read: readSnapshot,
      pulse: () => pb.authStore.record?.id === actor ? centerRequest('pulse', {}) : Promise.resolve({}),
      isVisible: () => document.visibilityState === 'visible' && navigator.onLine,
    });
    sync.current = worker;
    const available = () => document.visibilityState === 'visible' && navigator.onLine;
    const load = () => { if (alive && available()) void worker.refresh(); };
    const changed = () => {
      if (!alive || !available()) return;
      clearTimeout(debounce);
      debounce = setTimeout(load, 150);
    };
    const reconcile = () => { if (alive) void worker.reconcile(); };
    const focused = () => {
      if (document.visibilityState === 'visible') {
        changed();
      }
    };
    const unlock = () => { try { audio.current ||= new AudioContext(); void audio.current.resume(); } catch { /* Unsupported. */ } };
    const failure = (e: Event) => { if (alive) setState(s => ({...s, error: String((e as CustomEvent).detail)})); };
    // Hidden/offline tabs catch up on visibility/online; the external cron
    // continues delivering push without waking every browser queue.
    load();
    let unsubscribe: (() => Promise<void>) | undefined;
    void pb.collection('notificari').subscribe('*', event => { if (event.record.user_id === actor) changed(); })
      .then(off => { if (alive) unsubscribe = off; else void off().catch(() => {}); }).catch(() => {});
    const timer = setInterval(reconcile, NOTIFICATION_RECONCILE_MS);
    window.addEventListener('focus', focused);
    window.addEventListener('online', focused);
    document.addEventListener('visibilitychange', focused);
    window.addEventListener('notification-center-error', failure);
    document.addEventListener('pointerdown', unlock);
    navigator.serviceWorker?.addEventListener('message', changed);
    return () => {
      alive = false; invalidate(); worker.stop();
      if (sync.current === worker) sync.current = null;
      if (unsubscribe) void unsubscribe().catch(() => {});
      clearInterval(timer); clearTimeout(debounce);
      window.removeEventListener('focus', focused);
      window.removeEventListener('online', focused);
      document.removeEventListener('visibilitychange', focused);
      window.removeEventListener('notification-center-error', failure);
      document.removeEventListener('pointerdown', unlock);
      navigator.serviceWorker?.removeEventListener('message', changed);
    };
  }, [actor, readSnapshot, serverEnabled, invalidate]);
  useEffect(()=>{
    if(!actor)return;let token=pb.authStore.token;
    return pb.authStore.onChange((next,record)=>{
      if(record?.id===actor){token=next;return;}
      const device=localStorage.getItem('notification-device');
      if(device){void fetch('/api/notification-center/device',{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({action:'remove',id:device}),keepalive:true}).catch(()=>{});localStorage.removeItem('notification-device');}
      void navigator.serviceWorker?.getRegistration().then(reg=>reg?.active?.scriptURL.endsWith('/notifications-sw.js')?reg.pushManager.getSubscription():null).then(sub=>sub?.unsubscribe()).catch(()=>{});
    });
  },[actor]);
  const current=state.actor===actor?state:{enabled:false,loaded:!actor,inbox:[],error:'',publicKey:'',pushConfigured:false,queued:{pending:0,failed:0}};
  return <Context.Provider value={{...current,refresh}}>{children}</Context.Provider>;
}
