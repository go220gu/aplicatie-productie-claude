"use client";
import {useState} from 'react';
import {Mail,KeyRound,UserRound} from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import {useAuth} from '@/context/AuthProvider';
import {useAccountMail} from '@/hooks/useAccountMail';
import pb from '@/lib/pocketbase';

const input='mt-1 w-full rounded-xl border border-slate-300 p-3 font-normal';
const button='rounded-xl bg-indigo-700 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50';
const card='space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm';
const title='flex items-center gap-2 text-lg font-semibold';

function Account({id,email,verified}:{id:string;email:string;verified:boolean}) {
  const enabled=useAccountMail();
  const [busy,setBusy]=useState(false);
  const [mailMessage,setMailMessage]=useState('');
  const [error,setError]=useState('');
  const [changing,setChanging]=useState(!email);
  async function send(address:string,verify:boolean) {
    if(busy || pb.authStore.record?.id!==id)return;
    if(!address || (verify && (address!==email||verified)))return;
    if(!window.confirm('Confirmi că '+address+' este adresa ta și vrei să primești un link la această adresă?'))return;
    setMailMessage('');setBusy(true);
    try {
      if(verify) await pb.collection('users').requestVerification(email);
      else {
        if(pb.authStore.record?.emailVisibility) await pb.collection('users').update(id,{emailVisibility:false});
        await pb.collection('users').requestEmailChange(address);
      }
      setMailMessage('Verifică mesajele primite și folderul Spam. Finalizează operația din linkul temporar.');
    } catch {setMailMessage('Cererea nu a putut fi confirmată. Verifică adresa și reîncearcă mai târziu.');}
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
      {!enabled?<p className="text-sm text-slate-600">Serviciul de e-mail nu este disponibil. Pentru recuperarea contului contactează administratorul.</p>:<>
        <p className="text-sm text-slate-600">Dacă adresa veche este fictivă, asociază adresa ta reală. Nu trimite verificări către o adresă care nu îți aparține.</p>
        {email && <div className="flex flex-wrap gap-3 text-sm font-semibold text-indigo-700">
          <button disabled={busy} onClick={()=>{setChanging(!changing);setMailMessage('');}}>{changing?'Renunță':'Schimbă adresa'}</button>
          {!verified && !changing && <button disabled={busy} onClick={()=>send(email,true)}>Trimite din nou verificarea</button>}
        </div>}
        {changing && <form className="space-y-3" onSubmit={e=>{e.preventDefault();void send(String(new FormData(e.currentTarget).get('email')).trim(),false);}}>
          <label className="block text-sm font-semibold">Adresa ta reală<input type="email" name="email" required autoComplete="email" className={input}/></label>
          <p className="text-xs text-slate-600">La solicitare, adresa devine privată. După confirmare, adresa nouă o înlocuiește pe cea veche și trebuie să te autentifici din nou.</p>
          <button disabled={busy} className={button}>Asociază adresa de e-mail</button>
        </form>}
        {mailMessage && <p role="status" className="text-sm">{mailMessage}</p>}
      </>}
    </section>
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
  const {user}=useAuth();
  return <div className="min-h-dvh bg-slate-50 text-slate-900"><Sidebar/><main className="mx-auto max-w-2xl space-y-5 px-4 pb-10 pt-16 sm:p-8">
    <header><h1 className="flex items-center gap-2 text-2xl font-semibold"><UserRound/>Contul meu</h1>
      <p className="mt-2 break-words text-slate-600">{user?.name||user?.nume_complet||'Utilizator'}{user?.login_name?' · '+user.login_name:''}</p>
    </header>
    {user?.id && <Account key={user.id} id={user.id} email={user.email||''} verified={!!user.verified}/>}
  </main></div>;
}
