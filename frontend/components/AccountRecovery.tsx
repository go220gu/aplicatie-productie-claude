"use client";
import {useState} from 'react';
import {useAccountMail} from '@/hooks/useAccountMail';
import {useLanguage} from '@/context/LanguageContext';
import pb from '@/lib/pocketbase';

export default function AccountRecovery(){
  const enabled=useAccountMail();
  const {locale}=useLanguage();
  const en=locale==='en';
  const [open,setOpen]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  async function send(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(busy)return;
    const email=String(new FormData(event.currentTarget).get('address')||'').trim();
    setBusy(true);
    try {
      await pb.collection('users').requestPasswordReset(email);
      setMessage(en?'If the address is verified, check your inbox for the reset link.':'Dacă adresa este verificată, caută linkul de resetare în e-mail.');
    }catch{
      setMessage(en?'Request unavailable. Try again later.':'Cererea nu a putut fi confirmată. Reîncearcă mai târziu.');
    }finally{setBusy(false);}
  }
  if(!enabled)return <p className="mt-4 text-center text-xs text-slate-500">{en?'Forgot your password? Contact your administrator.':'Ai uitat parola? Contactează administratorul.'}</p>;
  return <div className="mt-4 text-sm">
    <button type="button" className="w-full font-semibold text-indigo-700" aria-expanded={open} onClick={()=>{setOpen(!open);setMessage('');}}>{open?(en?'Back to login':'Înapoi la login'):(en?'Forgot password?':'Am uitat parola')}</button>
    {open && <form onSubmit={send} className="mt-3 space-y-3 rounded-xl bg-slate-50 p-4">
      <label className="block">{en?'Verified email':'E-mail verificat'}<input type="email" name="address" autoComplete="email" required className="mt-1 w-full rounded-lg border bg-white p-2"/></label>
      <button disabled={busy} className="rounded-lg bg-indigo-700 px-4 py-2 text-white disabled:opacity-50">{en?'Send link':'Trimite linkul'}</button>
      {message && <p role="status">{message}</p>}
      <p className="text-xs text-slate-600">{en?'No verified address? Contact your administrator.':'Fără adresă verificată, cere ajutorul administratorului.'}</p>
    </form>}
  </div>;
}
