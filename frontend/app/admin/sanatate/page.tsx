"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { Activity, ArrowLeft, RefreshCw } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import { useAuth } from '@/context/AuthProvider';
import pb from '@/lib/pocketbase';
import { clearHealth, readHealth, subscribeHealth, summarize, SLOW_MS, type ServerHealth } from '@/lib/appHealth';

const colors = {ok:'bg-emerald-100 text-emerald-900', warn:'bg-amber-100 text-amber-900', neutral:'bg-slate-100 text-slate-700'};
function Line({name,value,tone='neutral'}:{name:string;value:string;tone?:keyof typeof colors}) {
  return <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-3 last:border-0">
    <dt className="text-sm text-slate-600">{name}</dt>
    <dd className={'max-w-full break-words rounded-lg px-2 py-1 text-sm font-medium '+colors[tone]}>{value}</dd>
  </div>;
}
const stamp = (time:number) => new Date(time).toLocaleString('ro-RO',{timeZone:'Europe/Bucharest'});
const card = 'min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm';
const note = 'mt-3 text-xs leading-5 text-slate-500';
const title = 'text-lg font-semibold text-slate-900';
const noSamples = () => readHealth('');
type Report = {at:number; online:boolean; realtime:boolean; pbMs:number|null; server?:ServerHealth; error?:string};

function Dashboard({uid}:{uid:string}) {
  const [report,setReport]=useState<Report>();
  const [busy,setBusy]=useState(true);
  const request = useRef<AbortController|null>(null);
  const samples = useSyncExternalStore(subscribeHealth,()=>readHealth(uid),noSamples);
  const stats = summarize(samples);
  const check = useCallback(async()=>{
    request.current?.abort();
    const controller = new AbortController();
    request.current=controller;
    const timeout=setTimeout(()=>controller.abort(),15000);
    const started=performance.now();
    const server=async()=>{
      const res=await fetch('/api/admin/health',{headers:{Authorization:'Bearer '+pb.authStore.token},cache:'no-store',signal:controller.signal});
      if(!res.ok) throw Error(res.status===401 || res.status===403 ? 'session' : 'server');
      return await res.json() as ServerHealth;
    };
    const [api,db]=await Promise.allSettled([
      server(),
      pb.health.check({requestKey:null,signal:controller.signal}).then(()=>Math.round(performance.now()-started)),
    ]);
    clearTimeout(timeout);
    if(request.current!==controller) return;
    request.current=null;
    setReport({at:Date.now(),online:navigator.onLine,realtime:pb.realtime.isConnected,
      pbMs:db.status==='fulfilled'?db.value:null,
      server:api.status==='fulfilled'?api.value:undefined,
      error:api.status==='rejected' ? (controller.signal.aborted?'Verificarea a depășit 15 secunde.':
        api.reason?.message==='session' ? 'Verifică sesiunea și drepturile de administrator.' : 'Serverul nu a putut fi verificat.') : undefined});
    setBusy(false);
  },[]);
  useEffect(()=>{
    // Defer the initial check so a transient mount does not start a second request.
    const timer=setTimeout(()=>void check(),0);
    return ()=>{clearTimeout(timer);request.current?.abort();request.current=null;};
  },[check]);
  const server=report?.server;
  const backup=server?.backup;
  const version=process.env.NEXT_PUBLIC_APP_BUILD_ID || 'development';
  const unavailable=report?'Neconfirmat':'Se verifică…';
  const config=(flag?:boolean)=>flag===undefined?unavailable:flag?'Configurat':'Configurare incompletă';

  return <div className="mx-auto max-w-6xl space-y-5">
    <Link href="/admin" className="inline-flex items-center gap-2 text-sm font-medium text-indigo-700"><ArrowLeft size={16}/>Administrare</Link>
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Sănătatea aplicației</h1>
        <p role="status" className="mt-1 text-sm text-slate-600">{busy?'Verific conexiunile…':report?'Verificare la '+stamp(report.at)+' · ora României':''}</p>
      </div>
      <button onClick={()=>{setBusy(true);void check();}} disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-indigo-700 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-800 disabled:opacity-60">
        <RefreshCw size={16} className={busy?'animate-spin motion-reduce:animate-none':''}/>Verifică din nou
      </button>
    </header>
    {report?.error && <p role="alert" className="rounded-xl bg-amber-100 p-4 text-amber-950">{report.error}</p>}
    <div className="grid gap-4 lg:grid-cols-2">
      <section className={card}><h2 className={title}>Conexiuni</h2><dl>
        <Line name="Rețeaua browserului" value={!report?unavailable:report.online?'Online':'Offline'} tone={!report?'neutral':report.online?'ok':'warn'}/>
        <Line name="Browser → PocketBase" value={report?.pbMs!=null?report.pbMs+' ms':unavailable} tone={!report?'neutral':report.pbMs===null||report.pbMs>=SLOW_MS?'warn':'ok'}/>
        <Line name="Autentificare server → PocketBase" value={server?server.authMs+' ms':unavailable} tone={!server?'neutral':server.authMs>=SLOW_MS?'warn':'ok'}/>
        <Line name="Actualizări în timp real" value={!report?unavailable:report.realtime?'Conectat':'Fără conexiune activă'} tone={report?.realtime?'ok':'neutral'}/>
      </dl><p className={note}>Valorile reflectă ultima verificare. Conexiunea în timp real poate fi inactivă dacă nu există abonamente.</p></section>
      <section className={card}><h2 className={title}>Copii de siguranță și versiune</h2><dl>
        <Line name="Ultima arhivă PocketBase" value={backup?.modified?stamp(backup.modified):backup?.state==='empty'?'Nicio arhivă':unavailable} tone={backup?.state==='empty'?'warn':'neutral'}/>
        <Line name="Versiune în browser" value={version}/>
        <Line name="Versiune pe server" value={server?.version||unavailable} tone={server && server.version!==version?'warn':'neutral'}/>
      </dl>
      {server && server.version!==version && <p className="text-sm text-amber-800">Salvează lucrul și reîncarcă pagina pentru versiunea nouă.</p>}
      <p className={note}>Data arhivei nu confirmă restaurarea datelor. Copiile făcute separat de furnizorul de găzduire nu apar aici.</p>
      <Link href="/admin/backup" className="mt-3 inline-block text-sm font-semibold text-indigo-700">Deschide pagina de backup →</Link></section>
      <section className={card}><h2 className={title}>Integrări</h2><dl>
        <Line name="Google Drive" value={config(server?.drive)}/>
        <Line name="Firebase" value={config(server?.firebase)}/>
        <Line name="Notificări V2" value={!server?unavailable:server.notifications?'Activate':'Dezactivate'}/>
      </dl><p className={note}>Verificăm prezența configurării pe server. Nu testăm livrarea notificărilor sau accesul la fișiere.</p></section>
      <section className={card}><h2 className={title}>Performanță în această filă</h2><dl>
        <Line name="Cereri API observate" value={String(stats.calls)}/>
        <Line name="Durată medie" value={stats.mean===null?'Fără măsurători':stats.mean+' ms'}/>
        <Line name="Cereri de cel puțin 3 secunde" value={String(stats.slow)} tone={stats.slow?'warn':'neutral'}/>
        <Line name="Răspunsuri HTTP 4xx și 5xx" value={String(stats.errors)} tone={stats.errors?'warn':'neutral'}/>
      </dl><p className={note}>Ultimele 200 de evenimente din această filă, inclusiv verificările de aici. Browserul nu a raportat codul HTTP pentru {stats.unknown} cereri.</p></section>
    </div>
    <section className={card}>
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className={title}>Incidente recente</h2>
        <button disabled={!samples.length} onClick={()=>clearHealth(uid)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-50">Resetează măsurătorile locale</button></div>
      <p className={note}>Până la 20 de evenimente din fila administratorului. Istoricul se pierde la reîncărcare sau deconectare.</p>
      {!stats.issues.length ? <p className="mt-4 flex items-center gap-2 text-sm text-slate-600"><Activity size={18}/>Niciun incident observat în eșantionul curent.</p> :
        <ul className="mt-3 divide-y divide-slate-100">{stats.issues.map((row,index)=><li key={index} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
          <span>{row.kind}{row.status?' · HTTP '+row.status:''}{row.ms!==undefined?' · '+row.ms+' ms':''}</span>
          <time className="text-slate-500">{stamp(row.at)}</time>
        </li>)}</ul>}
    </section>
  </div>;
}

export default function HealthPage() {
  const {user,isAdmin,isLoading}=useAuth();
  return <div className="min-h-dvh bg-slate-50 text-slate-900"><Sidebar/>
    <main className="min-w-0 px-4 pb-12 pt-16 sm:px-8 sm:pt-8">
      {isLoading?<p>Verific accesul…</p>:isAdmin && user?.id?<Dashboard key={user.id} uid={user.id}/>:<p role="alert">Acces rezervat administratorilor.</p>}
    </main>
  </div>;
}
