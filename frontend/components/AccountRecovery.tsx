"use client";
import {useState} from 'react';
import {useAccountMail} from '@/hooks/useAccountMail';
import {useLanguage} from '@/context/LanguageContext';
import {cont} from '@/lib/cont';

const input='mt-1 w-full rounded-lg border bg-white p-2';
export default function AccountRecovery(){
  const enabled=useAccountMail();
  const {locale}=useLanguage();
  const en=locale==='en',t=(ro:string,eng:string)=>en?eng:ro;
  const [open,setOpen]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [step,setStep]=useState<'identity'|'code'>('identity');
  const [identity,setIdentity]=useState('');
  async function send(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(busy)return;
    const f=new FormData(event.currentTarget);
    setBusy(true);setError('');
    try {
      if(step==='identity'){await cont('parola',{identitate:identity});setStep('code');}
      else {
        if(f.get('parola')!==f.get('repeta'))throw Error(t('Parolele nu coincid.','Passwords do not match.'));
        await cont('parola-noua',{identitate:identity,cod:f.get('cod'),parola:f.get('parola')});
        window.location.replace('/login?parola=schimbata');
      }
    }catch(e){setError(e instanceof Error?e.message:t('Reîncearcă mai târziu.','Try again later.'));}
    finally{setBusy(false);}
  }
  if(!enabled)return <p className="mt-4 text-center text-xs text-slate-500">{t('Ai uitat parola? Contactează administratorul.','Forgot your password? Contact your administrator.')}</p>;
  return <div className="mt-4 text-sm">
    <button type="button" className="w-full font-semibold text-indigo-700" aria-expanded={open} onClick={()=>{setOpen(!open);setStep('identity');setError('');}}>{open?t('Înapoi la autentificare','Back to login'):t('Am uitat parola','Forgot password?')}</button>
    {open && <form onSubmit={send} className="mt-3 space-y-3 rounded-xl bg-slate-50 p-4">
      {step==='identity'?<label className="block">{t('Nume de utilizator sau e-mail','Username or email')}<input name="identitate" autoComplete="username" required value={identity} onChange={e=>setIdentity(e.target.value)} className={input}/></label>:<>
        <p>{t('Dacă acest cont are o adresă verificată, am trimis un cod de 6 cifre. Verifică și Spam.','If this account has a verified address, we sent a 6-digit code. Check your spam folder too.')}</p>
        <label className="block">{t('Codul primit','Code')}<input name="cod" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required autoFocus className={input+' font-mono text-lg tracking-widest'}/></label>
        <label className="block">{t('Parola nouă','New password')}<input name="parola" type="password" autoComplete="new-password" minLength={8} maxLength={71} required className={input}/></label>
        <label className="block">{t('Repetă parola nouă','Repeat new password')}<input name="repeta" type="password" autoComplete="new-password" minLength={8} required className={input}/></label></>}
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <button disabled={busy} className="rounded-lg bg-indigo-700 px-4 py-2 text-white disabled:opacity-50">{step==='identity'?t('Trimite codul','Send code'):t('Schimbă parola','Change password')}</button>
      <p className="text-xs text-slate-600">{t('Fără adresă verificată, cere ajutorul administratorului.','No verified address? Contact your administrator.')}</p>
    </form>}
  </div>;
}
