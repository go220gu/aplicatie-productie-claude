"use client";
import {useState} from 'react';
import {Mail,KeyRound,UserRound} from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import {useAuth} from '@/context/AuthProvider';
import {useAccountMail,useStareCont} from '@/hooks/useAccountMail';
import DoiPasi from '@/components/DoiPasi';
import {cont,type Autentificare} from '@/lib/cont';
import pb from '@/lib/pocketbase';

const input='mt-1 w-full rounded-xl border border-slate-300 p-3 font-normal';
const button='rounded-xl bg-indigo-700 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50';
const card='space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm';
const title='flex items-center gap-2 text-lg font-semibold';

function Account({id,email,verified,name,twoStep}:{id:string;email:string;verified:boolean;name:string;twoStep:boolean}) {
  const enabled=useAccountMail();
  const [busy,setBusy]=useState(false);
  const [mailMessage,setMailMessage]=useState('');
  const [error,setError]=useState('');
  const [changing,setChanging]=useState(false);
  const [sent,setSent]=useState('');
  const [done,setDone]=useState('');
  async function send(address:string,password:string) {
    if(busy || pb.authStore.record?.id!==id)return;
    setMailMessage('');setDone('');setBusy(true);
    try {await cont('email',{adresa:address,parola:password});setSent(address);}
    catch(e){setMailMessage(e instanceof Error?e.message:'Codul nu a putut fi trimis.');}
    finally {setBusy(false);}
  }
  async function confirmCode(code:string) {
    setMailMessage('');setBusy(true);
    try {
      const r=await cont<Autentificare>('email-cod',{cod:code});
      setSent('');setChanging(false);setDone('Adresa este verificată.');
      if(pb.authStore.record?.id===id)pb.authStore.save(r.token,r.record);
    }catch(e){setMailMessage(e instanceof Error?e.message:'Codul nu a putut fi verificat.');}
    finally {setBusy(false);}
  }
  async function changePassword(e:React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if(busy || pb.authStore.record?.id!==id)return;
    const data=new FormData(e.currentTarget);
    const oldPassword=String(data.get('old')),password=String(data.get('new')),passwordConfirm=String(data.get('repeat'));
    if(password!==passwordConfirm){setError('Parolele noi nu coincid.');return;}
    if(password===oldPassword){setError('Alege o parolă diferită de cea actuală.');return;}
    setBusy(true);setError('');
    try {
      await pb.collection('users').update(id,{oldPassword,password,passwordConfirm},{requestKey:null});
      if(pb.authStore.record?.id===id)pb.authStore.clear();
      window.location.replace('/login?parola=schimbata');
    }catch{setError('Schimbarea nu a fost confirmată. Verifică parola actuală, lungimea parolei noi și conexiunea.');}
    finally{setBusy(false);}
  }
  return <>
    <section className={card}>
      <h2 className={title}><Mail size={20}/>Adresa de e-mail</h2>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="break-all">{email||'Fără adresă de e-mail'}</p>
        <span className={'rounded-full px-3 py-1 text-xs font-semibold '+(!email?'bg-slate-100':verified?'bg-emerald-100 text-emerald-900':'bg-amber-100 text-amber-900')}>{!email?'Neasociată':verified?'Verificată':'Neverificată'}</span>
      </div>
      {done && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">{done}</p>}
      {!enabled?<p className="text-sm text-slate-600">Trimiterea de e-mailuri nu este pornită în aplicație. Dacă uiți parola, o schimbă administratorul.</p>:sent?<form className="space-y-3" onSubmit={e=>{e.preventDefault();void confirmCode(String(new FormData(e.currentTarget).get('cod')));}}>
          <label className="block text-sm font-semibold">Scrie codul de 6 cifre trimis la {sent}<input name="cod" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required autoFocus className={input+' max-w-52 font-mono text-xl tracking-widest'} /></label>
          <p className="text-xs text-slate-600">Codul este valabil 15 minute. Dacă nu a ajuns, verifică și folderul Spam.</p>
          <div className="flex flex-wrap items-center gap-4"><button disabled={busy} className={button}>Verifică adresa</button><button type="button" className="text-sm font-semibold text-indigo-700" onClick={()=>{setSent('');setMailMessage('');}}>Altă adresă sau alt cod</button></div>
        </form>:verified&&!changing?<><p className="text-sm text-slate-600">Dacă uiți parola, primești aici un cod cu care alegi alta.</p><button className="text-sm font-semibold text-indigo-700" onClick={()=>{setChanging(true);setDone('');}}>Schimbă adresa</button></>:
        <form className="space-y-3" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void send(String(f.get('email')).trim(),String(f.get('parola')||''));}}>
          <label className="block text-sm font-semibold">Adresa ta de e-mail<input type="email" name="email" required autoComplete="email" defaultValue={changing?'':email} className={input}/></label>
          {verified && <label className="block text-sm font-semibold">Parola contului<input type="password" name="parola" required autoComplete="current-password" className={input}/></label>}
          <p className="text-xs text-slate-600">Primești un cod de 6 cifre, pe care îl scrii aici. Colegii nu îți văd adresa.</p>
          <div className="flex flex-wrap items-center gap-4"><button disabled={busy} className={button}>Trimite codul</button>{changing && <button type="button" className="text-sm font-semibold text-indigo-700" onClick={()=>setChanging(false)}>Renunță</button>}</div>
        </form>}
      {mailMessage && <p role="alert" className="text-sm text-red-700">{mailMessage}</p>}
    </section>
    <DoiPasi id={id} nume={name} activ={twoStep}/>
    <form className={card} onSubmit={changePassword}>
      <h2 className={title}><KeyRound size={20}/>Schimbă parola</h2>
      <label className="block text-sm font-semibold">Parola actuală<input className={input} name="old" type="password" autoComplete="current-password" required/></label>
      <label className="block text-sm font-semibold">Parola nouă<input className={input} name="new" type="password" autoComplete="new-password" minLength={8} required/></label>
      <label className="block text-sm font-semibold">Repetă parola nouă<input className={input} name="repeat" type="password" autoComplete="new-password" minLength={8} required/></label>
      <p className="text-xs text-slate-600">După salvare, autentifică-te din nou cu parola nouă.</p>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button disabled={busy} className={button}>Salvează parola nouă</button>
    </form>
  </>;
}

export default function AccountPage(){
  const {user}=useAuth(),stare=useStareCont(`${user?.id}:${user?.verified}:${user?.doi_pasi}`),[blocat,setBlocat]=useState(false);
  if(stare?.lipseste&&!blocat)setBlocat(true);
  const gata=blocat&&stare?.lipseste===false;
  return <div className="min-h-dvh bg-slate-50 text-slate-900">{!blocat&&<Sidebar/>}<main className="mx-auto max-w-2xl space-y-5 px-4 pb-10 pt-16 sm:p-8">
    <header><h1 className="flex items-center gap-2 text-2xl font-semibold"><UserRound/>Contul meu</h1>
      <p className="mt-2 break-words text-slate-600">{user?.name||user?.nume_complet||'Utilizator'}{user?.login_name?' · '+user.login_name:''}</p>
    </header>
    {blocat&&<section role="status" className={'flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-5 '+(gata?'border-emerald-200 bg-emerald-50':'border-indigo-200 bg-indigo-50')}><div className="min-w-0 flex-1 basis-64"><h2 className="font-semibold">{gata?'Contul este verificat':'Încă un pas până la aplicație'}</h2><p className="mt-1 text-sm text-slate-700">{gata?'Poți lucra mai departe.':'Administratorul cere conturi verificate. '+(stare?.ceruta==='email'?'Confirmă mai jos adresa de e-mail.':stare?.ceruta==='doi_pasi'?'Pornește mai jos verificarea în doi pași.':stare?.email?'Confirmă adresa de e-mail sau pornește verificarea în doi pași, la alegere.':'Pornește mai jos verificarea în doi pași.')}</p></div>{gata?<button className={button} onClick={()=>window.location.replace('/')}>Deschide aplicația</button>:<button className="text-sm font-semibold text-indigo-700" onClick={()=>{pb.authStore.clear();window.location.replace('/login');}}>Ieși din cont</button>}</section>}
    {user?.id && <Account key={user.id} id={user.id} email={user.email||''} verified={!!user.verified} name={String(user.login_name||user.email||user.name||'')} twoStep={!!user.doi_pasi}/>}
  </main></div>;
}
