"use client";
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {ArrowLeft,ShieldCheck} from 'lucide-react';
import VerificareCeruta from '@/components/VerificareCeruta';
import AdminAccountMail from '@/components/AdminAccountMail';
import {DoiPasiEchipa} from '@/components/DoiPasi';
import Sidebar from '@/components/Sidebar';
import {useAuth} from '@/context/AuthProvider';
import pb from '@/lib/pocketbase';
import type {LoginMode,LoginSettings} from '@/lib/loginIdentity';

type Settings=LoginSettings & {editable:boolean;host:string};
const labels:Record<LoginMode,string>={legacy:'E-mail existent',mixed:'Nume de utilizator sau e-mail',local:'Doar nume de utilizator',custom:'Configurare personalizată'};
const card='rounded-2xl border border-slate-200 bg-white p-5 shadow-sm';
const button='rounded-xl bg-indigo-700 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50';

function Configuration({settings:s,onSaved}:{settings:Settings;onSaved:()=>void}) {
  const [mode,setMode]=useState(s.mode==='local'?'local':'mixed');
  const [min,setMin]=useState(Math.max(s.min,8));
  const [confirm,setConfirm]=useState(false);
  const [disableAlerts,setDisableAlerts]=useState(false);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const locked=!s.editable || !!s.blocked;
  const changed=mode!==s.mode || min!==s.min;
  const submit=async(e:React.FormEvent)=>{
    e.preventDefault();
    if(locked||saving||!confirm||!changed) return;
    if(!window.confirm('Aplici modificările pentru toate conturile din '+s.host+'?'))return;
    setSaving(true);setError('');
    try {
      const response=await fetch('/api/admin/security',{method:'POST',
        headers:{Authorization:'Bearer '+pb.authStore.token,'Content-Type':'application/json'},
        body:JSON.stringify({mode,min,confirm,disableAlerts,revision:s.revision})});
      const data=await response.json();
      if(!response.ok||!data.ok){setError(data.error||'Salvarea nu a fost confirmată.');return;}
      onSaved();
    } catch {setError('Verifică starea serverului și reîncarcă pagina înainte de a reîncerca.');}
    finally {setSaving(false);}
  };
  return <>
    <section className={card}>
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">{labels[s.mode]}</h2>
      <span className="break-all rounded-lg bg-slate-100 px-3 py-1 text-sm">{s.host}</span></div>
      <dl className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {([['Conturi',s.total],['Fără nume de login',s.missing],['E-mailuri verificate',s.verified],['Marcaj public în baza de date',s.publicEmails]] as const).map(([label,count])=>
          <div key={label} className="rounded-xl bg-slate-50 p-3"><dt className="text-xs text-slate-600">{label}</dt><dd className="mt-1 text-2xl font-semibold">{count}</dd></div>)}
      </dl>
      <p className="mt-4 text-sm">Parolă de minimum {s.min} caractere · Alerte de conectare {s.mailAlerts?'active':'inactive'}</p>
      <Link href="/admin/users" className="mt-4 inline-block text-sm font-semibold text-indigo-700">Gestionează utilizatorii →</Link>
    </section>
    {s.blocked && <p role="alert" className="rounded-xl bg-amber-100 p-4">{s.blocked}</p>}
    {!s.editable && <p className="rounded-xl bg-indigo-50 p-4 text-sm">Metodele de autentificare și regulile pentru parole sunt doar pentru consultare. Pentru modificări, administratorul serverului trebuie să activeze temporar ALLOW_AUTH_SETUP și să verifice adresa PocketBase. Setările de e-mail se gestionează separat.</p>}
    <form className={card} onSubmit={submit}>
      <fieldset disabled={locked||saving} className="min-w-0 space-y-4">
        <legend className="mb-3 text-lg font-semibold">Metode de autentificare</legend>
        {(['mixed','local'] as const).map(key=>{
          const unavailable=key==='local' && s.missing>0;
          return <label key={key} className={'flex gap-3 rounded-xl border p-4 '+(mode===key?'border-indigo-500 bg-indigo-50':'border-slate-200')}>
            <input type="radio" name="mode" value={key} checked={mode===key} disabled={unavailable} onChange={()=>{setMode(key);setConfirm(false);}}/>
            <span><strong>{labels[key]}</strong><span className="mt-1 block text-sm text-slate-600">{key==='mixed'?
            'Păstrează accesul prin adresele existente. Orice adresă salvată poate fi folosită la login, inclusiv una neverificată.':
            unavailable?'Completează întâi numele de login pentru toate conturile.':'Pentru instalarea locală. Adresa rămâne opțională și nu permite autentificarea. Nu necesită SMTP.'}</span></span>
          </label>;
        })}
        <label className="block text-sm font-semibold">Lungimea minimă pentru parole noi
          <input type="number" required min={Math.max(8,s.min)} max={128} value={min||''} onChange={e=>{setMin(Number(e.target.value));setConfirm(false);}} className="ml-3 w-20 rounded-lg border p-2"/>
        </label>
        <p className="text-sm text-slate-600">Parolele actuale rămân valabile. Pentru conturi noi recomandăm cel puțin 12 caractere. Nu reducem minimul existent.</p>
        {s.mailAlerts && <label className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm"><input type="checkbox" className="mt-1" checked={disableAlerts} onChange={e=>setDisableAlerts(e.target.checked)}/>Accept oprirea alertelor automate de conectare pentru întreaga colecție, pentru a evita trimiterea la adrese fictive.</label>}
        <p className="text-sm text-slate-600">Prima activare adaugă câmpul unic login_name și face e-mailul opțional. Conturile existente nu sunt redenumite. Testează autentificarea cu numele tău într-o fereastră privată înainte să dezactivezi loginul prin e-mail.</p>
        <label className="flex items-start gap-2 text-sm"><input className="mt-1" type="checkbox" checked={confirm} onChange={e=>setConfirm(e.target.checked)}/>Am verificat serverul, am o copie de siguranță recentă și acces la panoul PocketBase.</label>
        <button className={button} disabled={!changed||!confirm||(s.mailAlerts&&!disableAlerts)}>{saving?'Se salvează…':'Aplică pe server'}</button>
      </fieldset>
      {error && <p className="mt-3 text-red-700" role="alert">{error}</p>}
    </form>
  </>;
}

function SecuritySettings(){
  const [settings,setSettings]=useState<Settings>();
  const [error,setError]=useState('');
  const [revision,reload]=useState(0);
  const [saved,setSaved]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    const read=async()=>{
      try{
        const res=await fetch('/api/admin/security',{headers:{Authorization:'Bearer '+pb.authStore.token},signal:controller.signal,cache:'no-store'});
        const data=await res.json();
        if(controller.signal.aborted)return;
        if(!res.ok){setError(data.error||'Configurația nu este disponibilă.');return;}
        setSettings(data);
      }catch{if(!controller.signal.aborted)setError('Conexiunea cu serverul nu este disponibilă.');}
    };
    void read();
    return ()=>controller.abort();
  },[revision]);
  return <div className="mx-auto max-w-3xl space-y-5">
    <Link href="/admin" className="inline-flex items-center gap-2 text-sm text-indigo-700"><ArrowLeft size={16}/>Administrare</Link>
    <h1 className="flex items-center gap-3 text-2xl font-semibold"><ShieldCheck className="shrink-0 text-indigo-600"/>Securitate și autentificare</h1>
    <AdminAccountMail/>
    <VerificareCeruta/>
    <DoiPasiEchipa/>
    {saved && <p role="status" className="rounded-xl bg-emerald-50 p-4">Configurația a fost salvată. Redeschide formularul de utilizatori pentru a vedea modificările.</p>}
    {error?<div role="alert" className={card}>{error} <button className="text-indigo-700" onClick={()=>{setError('');reload(n=>n+1);}}>Reîncearcă</button></div>:
      settings?<Configuration settings={settings} onSaved={()=>{setSettings(undefined);setSaved(true);reload(n=>n+1);}}/>:<p role="status">Citesc configurația…</p>}
  </div>;
}

export default function SecurityPage(){
  const {isAdmin,isLoading,user}=useAuth();
  return <div className="min-h-dvh bg-slate-50 text-slate-900"><Sidebar/><main className="min-w-0 px-4 pb-10 pt-16 sm:p-8">
    {isLoading?null:isAdmin&&user?.id?<SecuritySettings key={user.id}/>:<p>Acces rezervat administratorilor.</p>}
  </main></div>;
}
