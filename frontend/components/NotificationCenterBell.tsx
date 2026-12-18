"use client";
import {useEffect,useRef,useState,useId} from 'react';
import {createPortal} from 'react-dom';
import {Bell,X,CheckCheck,RefreshCw,ChevronDown,Settings2} from 'lucide-react';
import {useRouter} from 'next/navigation';
import {useNotificationCenter} from './NotificationCenterProvider';
import {centerRequest,retryLocalNotifications,discardFailedNotifications,resetNativeDeviceSync} from '@/lib/notificationClient';
import {safeNotificationLink} from '@/lib/notificationCenter';
import {groupInbox,notificationPopoverPosition,type InboxNotification} from '@/lib/notificationInbox';
import {useAuth} from '@/context/AuthProvider';
import pb from '@/lib/pocketbase';
import {clearNotificationPages} from '@/lib/notificationClear';
export default function NotificationCenterBell(){
  const center=useNotificationCenter(),router=useRouter(),instance=useId(),[open,setOpen]=useState(false),[history,setHistory]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
  const anchor=useRef<HTMLButtonElement>(null),panel=useRef<HTMLElement>(null);
  const [position,setPosition]=useState({left:8,top:8,width:390,height:400});
  const [selected,setSelected]=useState<string[]>([]),[cleared,setCleared]=useState<string[]>([]),[historyRows,setHistoryRows]=useState<InboxNotification[]>([]),[historyPage,setHistoryPage]=useState(1),[historyRefresh,setHistoryRefresh]=useState(0),[more,setMore]=useState(false),[historyBusy,setHistoryBusy]=useState(false);
  const [collapsed,setCollapsed]=useState<string[]>([]),[settings,setSettings]=useState(false);
  const {user}=useAuth();
  useEffect(()=>{setOpen(false);setHistory(false);setHistoryRows([]);setSelected([]);setCleared([]);setNotice('');setCollapsed([]);},[user?.id]);
  useEffect(()=>{
    if(!open)return;
    const reposition=()=>{if(anchor.current)setPosition(notificationPopoverPosition(anchor.current.getBoundingClientRect(),innerWidth,innerHeight));};
    const outside=(e:PointerEvent)=>{if(!panel.current?.contains(e.target as Node)&&!anchor.current?.contains(e.target as Node))setOpen(false);};
    const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setOpen(false);anchor.current?.focus();}};
    const other=(e:Event)=>{if((e as CustomEvent).detail!==instance)setOpen(false);};
    reposition();window.dispatchEvent(new CustomEvent('notification-popover-open',{detail:instance}));
    document.addEventListener('pointerdown',outside,true);document.addEventListener('keydown',escape,true);window.addEventListener('resize',reposition);window.addEventListener('scroll',reposition,true);window.addEventListener('notification-popover-open',other);
    return()=>{document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',escape,true);window.removeEventListener('resize',reposition);window.removeEventListener('scroll',reposition,true);window.removeEventListener('notification-popover-open',other);};
  },[open,instance]);
  useEffect(()=>{
    if(!open||!history)return;let alive=true;setHistoryBusy(true);
    void centerRequest('history?page=1').then(data=>{if(alive){setHistoryRows(data.items);setHistoryPage(1);setMore(data.items.length===100);}}).catch(e=>{if(alive)setNotice(e.message);}).finally(()=>{if(alive)setHistoryBusy(false);});
    return()=>{alive=false;};
  },[open,history,historyRefresh]);
  const clear=async(ids?:string[],orderId?:string)=>{
    setBusy(true);setNotice('Se curăță notificările…');let skipped=0,total=0;
    const accept=(data:{ids:string[];skipped:number})=>{setCleared(previous=>[...new Set([...previous,...data.ids])]);skipped+=data.skipped;total+=data.ids.length;setNotice(`${total} notificări curățate. Se continuă…`);};
    try{
      const actor=user?.id;
      await clearNotificationPages({ids,orderId,request:body=>centerRequest('clear',body),onPage:accept,
        onRetry:attempt=>setNotice(`${total} notificări curățate. Conexiune ocupată; reîncercare automată ${attempt}/3…`),
        isCurrent:()=>!!actor&&pb.authStore.record?.id===actor});
      setSelected([]);setNotice(`${total} notificări curățate.${skipped?' Alertele cu confirmare obligatorie se verifică din fereastra lor.':''}`);await center.refresh();
    }catch(e){setNotice(`${total?`${total} notificări au fost deja curățate. `:''}${(e as Error).message} Poți relua curățarea pentru cele rămase.`);void center.refresh();}finally{setBusy(false);}
  };
  const toggle=(ids:string[])=>setSelected(previous=>ids.every(id=>previous.includes(id))?previous.filter(id=>!ids.includes(id)):[...new Set([...previous,...ids])]);
  const enable=async()=>{setBusy(true);setNotice('');try{
    const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
    const standalone=matchMedia('(display-mode: standalone)').matches||(navigator as Navigator & {standalone?:boolean}).standalone;
    if(ios&&!standalone)throw Error('Pe iPhone/iPad: Safari → Partajare → Adaugă pe ecranul principal. Deschide aplicația din acea pictogramă, apoi activează notificările.');
    if(!window.isSecureContext||!('Notification'in window)||!('serviceWorker'in navigator)||!('PushManager'in window))throw Error('Acest browser nu permite push aici. Folosește HTTPS și un browser actualizat.');
    if(!center.pushConfigured)throw Error('Serverul push nu este configurat încă. Administratorul poate verifica în Administrare → Notificări.');
    // The permission request remains directly inside the user's tap, before awaits.
    if(await Notification.requestPermission()!=='granted')throw Error('Permisiunea nu a fost acordată. O poți modifica din setările browserului/telefonului.');
    const registration=await navigator.serviceWorker.register('/notifications-sw.js',{scope:'/'});await navigator.serviceWorker.ready;
    const bytes=Uint8Array.from(atob(center.publicKey.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(center.publicKey.length/4)*4,'=')),c=>c.charCodeAt(0));
    let subscription=await registration.pushManager.getSubscription();const existing=subscription?.options.applicationServerKey;if(subscription&&existing&&btoa(String.fromCharCode(...new Uint8Array(existing))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')!==center.publicKey){await subscription.unsubscribe();subscription=null;}
    subscription ||= await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes.buffer});
    const result=await centerRequest('device',{subscription:subscription.toJSON(),label:navigator.userAgent.slice(0,100)});localStorage.setItem('notification-device',result.id);resetNativeDeviceSync();setNotice('Dispozitiv conectat. Poți închide aplicația pentru un test din administrare.');
  }catch(e){setNotice((e as Error).message);}finally{setBusy(false);}};
  const active=center.inbox.filter(n=>!n.citit&&!cleared.includes(n.id));
  const unread=active.length,groups=groupInbox(history?historyRows:active),visibleIds=active.map(n=>n.id),selectedVisible=selected.filter(id=>visibleIds.includes(id));
  return <>
    <button ref={anchor} aria-label="Notificări" aria-expanded={open} aria-controls={open?instance:undefined} onClick={()=>{setOpen(value=>!value);setNotice('');}} className="relative rounded-full p-3 text-slate-500 hover:bg-slate-100 hover:text-indigo-600">
      <Bell size={20}/>{(unread>0||center.error||center.queued.failed>0)&&<span className="absolute right-0 top-0 rounded-full bg-red-600 px-1 text-[10px] text-white">{center.error||center.queued.failed?'!':unread>=100?'99+':unread}</span>}
    </button>
    {open&&createPortal(<section ref={panel} id={instance} role="dialog" aria-label="Centrul de notificări" style={position} className="fixed z-[100000] flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-800 shadow-2xl">
      <header className="flex shrink-0 items-center gap-1 border-b px-3 py-2">
        <b className="mr-auto text-sm">Notificări {unread>0&&<span className="ml-1 text-xs text-indigo-600">{unread>=100?'99+':unread}</span>}</b>
        <button title="Reîncarcă" aria-label="Reîncarcă" disabled={busy} className="rounded p-1.5 hover:bg-slate-100" onClick={()=>{void center.refresh();setHistoryRefresh(value=>value+1);}}><RefreshCw size={14}/></button>
        <button title="Opțiuni notificări" aria-label="Opțiuni notificări" aria-expanded={settings} className="rounded p-1.5 hover:bg-slate-100" onClick={()=>setSettings(value=>!value)}><Settings2 size={14}/></button>
        <button aria-label="Închide notificările" className="rounded p-1.5 hover:bg-slate-100" onClick={()=>{setOpen(false);anchor.current?.focus();}}><X size={16}/></button>
      </header>
      <div className="flex shrink-0 items-center gap-1 border-b px-2 py-1.5 text-xs">
        <button aria-pressed={!history} className={`rounded px-2 py-1.5 ${!history?'bg-indigo-50 font-semibold text-indigo-700':'hover:bg-slate-100'}`} onClick={()=>{setHistory(false);setSelected([]);}}>Active</button>
        <button aria-pressed={history} className={`rounded px-2 py-1.5 ${history?'bg-indigo-50 font-semibold text-indigo-700':'hover:bg-slate-100'}`} onClick={()=>{setHistory(true);setSelected([]);}}>Istoric</button>
        {!history&&<button disabled={busy||!unread} className="ml-auto flex items-center gap-1 rounded px-2 py-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40" onClick={()=>void clear()}><CheckCheck size={14}/> Curăță toate</button>}
      </div>
      {settings&&<div className="shrink-0 border-b bg-slate-50 px-3 py-2 text-xs"><button disabled={busy} className="text-indigo-700 underline" onClick={()=>void enable()}>Activează pe acest dispozitiv</button><p className="mt-1 text-[11px] text-slate-500">Permisiunile și sunetul sunt controlate și de telefon/browser.</p></div>}
      {(center.queued.pending>0||center.queued.failed>0)&&<div className="shrink-0 border-b bg-amber-50 p-2 text-xs">{center.queued.pending} în așteptare · {center.queued.failed} necesită verificare. {center.queued.failed>0&&<><button className="ml-2 underline" onClick={async()=>{await retryLocalNotifications();await center.refresh();}}>Reîncearcă</button><button className="ml-2 underline" onClick={async()=>{if(confirm('Renunți numai la notificările locale care nu au putut fi validate?')){await discardFailedNotifications();await center.refresh();}}}>Renunță la cele invalide</button></>}</div>}
      {(center.error||notice)&&<p role="status" className="shrink-0 border-b bg-amber-50 px-3 py-2 text-xs">{notice||center.error}</p>}
      {!history&&selectedVisible.length>0&&<div className="flex shrink-0 items-center justify-between border-b bg-indigo-50 px-3 py-1.5 text-xs"><span>{selectedVisible.length} selectate</span><button disabled={busy} className="font-semibold text-indigo-700" onClick={()=>void clear(selectedVisible)}>Curăță selectate</button></div>}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
        {history&&historyBusy&&<p className="p-3 text-center text-xs text-slate-500">Se încarcă istoricul…</p>}
        {groups.map(group=>{
          const ids=group.notes.filter(n=>!n.citit).map(n=>n.id),folded=collapsed.includes(group.id);
          return <article key={group.id} className="mb-2 overflow-hidden rounded-lg border border-slate-200">
            <div className="flex items-start gap-1 bg-slate-50 px-2 py-2">
              {!history&&<input type="checkbox" aria-label={`Selectează grupul ${group.label}`} className="mt-0.5 shrink-0" disabled={busy} checked={ids.length>0&&ids.every(id=>selected.includes(id))} onChange={()=>toggle(ids)}/>}
              <button aria-expanded={!folded} className="flex min-w-0 flex-1 items-start gap-1 text-left" onClick={()=>setCollapsed(previous=>folded?previous.filter(id=>id!==group.id):[...previous,group.id])}>
                <ChevronDown size={13} className={`mt-0.5 shrink-0 transition-transform ${folded?'-rotate-90':''}`}/><span className="min-w-0 break-words text-xs font-semibold leading-4">{group.label}</span><span className="ml-auto rounded bg-white px-1 text-[10px] text-slate-500">{group.notes.length}</span>
              </button>
              {!history&&<button disabled={busy} title="Curăță notificările acestui grup" aria-label={`Curăță grupul ${group.label}`} className="shrink-0 rounded p-0.5 text-slate-500 hover:bg-white" onClick={()=>void clear(ids,group.id==='other'?undefined:group.id)}><X size={13}/></button>}
            </div>
            {!folded&&group.notes.map(note=><div key={note.id} className={`flex items-start gap-2 border-t px-2 py-2 ${note.citit?'bg-white':'bg-indigo-50/40'}`}>
              {!history&&<input type="checkbox" className="mt-1 shrink-0" disabled={busy} aria-label={`Selectează notificarea ${note.title}`} checked={selected.includes(note.id)} onChange={()=>toggle([note.id])}/>}
              <button className="min-w-0 flex-1 text-left" onClick={async()=>{try{await centerRequest('read',{id:note.id});await center.refresh();setOpen(false);router.push(safeNotificationLink(note.link));}catch(e){setNotice((e as Error).message);}}}>
                <b className="block break-words text-xs leading-4">{note.title}</b><p className="mt-0.5 whitespace-pre-wrap break-words text-xs leading-4 text-slate-600">{note.text}</p><small className="mt-1 block text-[10px] text-slate-400">{new Date(note.created.replace(' ','T')).toLocaleString('ro-RO')}{history&&note.citit?' · Citită':''}</small>
              </button>
              {!history&&<button disabled={busy} title="Curăță notificarea" aria-label={`Curăță notificarea ${note.title}`} className="shrink-0 rounded p-0.5 text-slate-400 hover:bg-white hover:text-slate-700" onClick={()=>void clear([note.id])}><X size={12}/></button>}
            </div>)}
          </article>;
        })}
        {!groups.length&&!historyBusy&&<p className="p-5 text-center text-xs text-slate-500">{history?'Nu ai notificări în istoric.':'Nu ai notificări active.'}</p>}
        {history&&more&&<button disabled={historyBusy} className="w-full rounded border p-2 text-xs text-indigo-700" onClick={async()=>{setHistoryBusy(true);try{const page=historyPage+1,data=await centerRequest(`history?page=${page}`);setHistoryRows(previous=>[...new Map([...previous,...data.items].map(note=>[note.id,note])).values()]);setHistoryPage(page);setMore(data.items.length===100);}catch(e){setNotice((e as Error).message);}finally{setHistoryBusy(false);}}}>Încarcă mai vechi</button>}
      </div>
      <footer className="shrink-0 border-t px-3 py-1.5 text-[10px] text-slate-500">Curățarea mută notificările în istoric.</footer>
    </section>,document.body)}
  </>;
}
