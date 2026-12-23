"use client";
import {useEffect,useState} from 'react';
import {useHydrated} from '@/hooks/useHydrated';
import pb from '@/lib/pocketbase';

function readLink() {
  const match=/^#(asociere|verificare|resetare)=([a-zA-Z0-9._-]+)$/.exec(window.location.hash);
  return match?{action:match[1],token:match[2]}:null;
}
function ConfirmForm(){
  const [link]=useState(readLink);
  const [done,setDone]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  useEffect(()=>{
    if(window.location.hash)window.history.replaceState(window.history.state,'',window.location.pathname);
  },[]);
  const reset=link?.action==='resetare',verify=link?.action==='verificare';
  async function submit(e:React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if(!link||busy)return;
    const data=new FormData(e.currentTarget);
    const password=String(data.get('password')||'');
    if(reset&&password!==data.get('repeat')){setError('Parolele nu coincid.');return;}
    setBusy(true);setError('');
    try {
      const users=pb.collection('users');
      if(verify)await users.confirmVerification(link.token);
      else if(reset)await users.confirmPasswordReset(link.token,password,password);
      else await users.confirmEmailChange(link.token,password);
      if(!verify)pb.authStore.clear();
      else if(pb.authStore.isValid)await users.authRefresh().catch(()=>{});
      setDone(true);
    }catch{setError(verify?'Verificarea a eșuat. Redeschide linkul original sau solicită unul nou.':'Verifică parola și conexiunea. Dacă linkul a expirat, solicită unul nou.');}
    finally{setBusy(false);}
  }
  const input='mt-2 w-full rounded-xl border p-3 font-normal';
  return <section className="w-full max-w-md space-y-5 rounded-3xl border bg-white p-7 shadow-lg">
    <h1 className="text-2xl font-semibold">{!link?'Link invalid':reset?'Resetarea parolei':verify?'Verificarea adresei':'Asocierea adresei noi'}</h1>
    {!link?<p>Deschide din nou linkul complet din mesaj.</p>:done?
      <p role="status" className="rounded-xl bg-emerald-50 p-4 text-emerald-900">{verify?'Adresa este verificată.':reset?'Parola a fost schimbată. Autentifică-te din nou.':'Noua adresă a fost confirmată. Autentifică-te din nou.'}</p>:
      <form className="space-y-4" onSubmit={submit}>
        <p className="text-sm text-slate-600">{reset?'Alege o parolă nouă pentru contul tău.':verify?'Confirmă că această adresă îți aparține.':'Introdu parola actuală numai dacă tu ai cerut asocierea adresei.'}</p>
        {!verify && <label className="block text-sm font-semibold">{reset?'Parolă nouă':'Parola actuală'}<input type="password" autoComplete={reset?'new-password':'current-password'} name="password" required minLength={reset?8:undefined} className={input}/></label>}
        {reset && <label className="block text-sm font-semibold">Repetă parola nouă<input type="password" name="repeat" autoComplete="new-password" required minLength={8} className={input}/></label>}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <button disabled={busy} className="w-full rounded-xl bg-indigo-700 p-3 font-semibold text-white disabled:opacity-50">{busy?'Se verifică…':reset?'Salvează parola':'Confirmă adresa'}</button>
      </form>}
    <a className="inline-block text-sm font-semibold text-indigo-700" href={pb.authStore.isValid?'/cont':'/login'}>{pb.authStore.isValid?'Contul meu':'Autentificare'}</a>
  </section>;
}
export default function ConfirmationPage(){
  const ready=useHydrated();
  return <main className="flex min-h-dvh items-center justify-center bg-slate-50 p-4 text-slate-900">{ready&&<ConfirmForm/>}</main>;
}
