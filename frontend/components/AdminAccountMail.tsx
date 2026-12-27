"use client";
import {useState} from 'react';
import {Mail} from 'lucide-react';
import pb from '@/lib/pocketbase';
import type {mailInfo} from '@/lib/server/accountMail';

type Config=Awaited<ReturnType<typeof mailInfo>>;
const field='mt-1 w-full rounded-lg border border-slate-300 p-2.5 font-normal';
const button='rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50';

export default function AdminAccountMail(){
  const [config,setConfig]=useState<Config>();
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const [replace,setReplace]=useState(false);
  const [revision,setRevision]=useState(0);

  async function run(action:'read'|'enable'|'disable'|'test',form?:HTMLFormElement) {
    if(busy)return;
    const values=form?Object.fromEntries(new FormData(form)):{};
    if(action!=='read'){
      const confirmation=action==='test'?'Trimiți un mesaj de test la '+values.to+'?':action==='disable'?
        'Oprești verificările, asocierile și recuperarea pentru toți utilizatorii? Linkurile existente nu vor funcționa cât timp serviciul este oprit.':
        'Actualizezi expeditorul PocketBase și cele trei șabloane pentru întreaga firmă? Păstrează înainte o copie a setărilor și șabloanelor actuale.';
      if(!window.confirm(confirmation))return;
    }
    setBusy(true);setError('');setMessage('');
    const request=async(body?:Record<string,unknown>)=>{
      const response=await fetch('/api/admin/account-mail',{method:body?'POST':'GET',cache:'no-store',
        headers:{Authorization:'Bearer '+pb.authStore.token,'Content-Type':'application/json'},
        body:body?JSON.stringify(body):undefined});
      const data=await response.json();
      if(!response.ok)throw Error(data.error||'Configurare indisponibilă.');
      return data;
    };
    try{
      if(action!=='read'){
        await request({...values,action,replaceSMTP:replace,confirm:true});
        setMessage(action==='test'?'Cererea de test a fost acceptată. Verifică mesajele primite și Spam.':action==='enable'?'Serviciu activat. Trimite un test către o adresă pe care o controlezi.':'Serviciul de e-mail pentru conturi este oprit.');
        if(action==='test')return;
      }
      const next=await request();
      setConfig(next);setReplace(!next.smtp&&next.allowSMTP);setRevision(n=>n+1);
    }catch(e){setError(e instanceof Error?e.message:'Configurare indisponibilă.');}
    finally{setBusy(false);}
  }
  return <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 text-sm shadow-sm">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-lg font-semibold"><Mail size={20}/>E-mail pentru conturi</h2>
      <button disabled={busy} className="font-semibold text-indigo-700" onClick={()=>run('read')}>{config?'Reîncarcă':'Verifică și configurează'}</button>
    </div>
    <p className="text-slate-600">Opțional. Instalarea locală poate funcționa cu nume de utilizator și parolă, fără SMTP.</p>
    {config && <div key={revision} className="space-y-4">
      <p className="rounded-xl bg-slate-100 p-3 font-medium">Conturi {config.enabled?'· activ':'· oprit'} · SMTP {config.smtp?'activ':'oprit'} · Protecția recuperării {config.policy?'instalată':'neconfirmată'}</p>
      <p className={config.privateEmails?'text-emerald-800':'text-amber-900'}>{config.privateEmails?'Protecție activă. PocketBase ascunde adresele celorlalți utilizatori, inclusiv pentru conturile vechi.':'Protecția adreselor vechi nu este confirmată. Actualizează account_mail.pb.js în PocketBase.'}</p>
      {!config.policy && <p className="text-amber-900">Instalează extensia account_mail.pb.js în PocketBase pentru a restricționa recuperarea la adrese verificate.</p>}
      {!config.editable && <p>Setările de e-mail sunt doar pentru consultare. Pentru modificări, administratorul serverului poate activa temporar ALLOW_MAIL_SETUP.</p>}
      <p className="break-all">Adresă linkuri noi <strong>{config.url||'Configurează ACCOUNT_MAIL_APP_URL pe server'}</strong></p>
      {config.activeUrl && <p className="break-all">Adresă din șablonul actual · {config.activeUrl}</p>}
      <form onSubmit={e=>{e.preventDefault();void run('enable',e.currentTarget);}}>
        <fieldset disabled={!config.editable||!config.policy||busy} className="min-w-0 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="font-semibold">Numele firmei<input className={field} name="brand" required maxLength={80} defaultValue={config.brand}/></label>
            <label className="font-semibold">Adresa expeditorului<input type="email" className={field} name="sender" required defaultValue={config.sender}/></label>
          </div>
          <label className="block font-semibold">Logo public HTTPS (opțional)<input type="url" name="logo" className={field} defaultValue={config.logo} placeholder="https://firma.ro/logo.png"/></label>
          <p>Se folosesc setările SMTP existente în PocketBase. Expeditorul se aplică întregii instanțe, inclusiv altor mesaje de sistem.</p>
          {config.allowSMTP?<label className="flex gap-2"><input type="checkbox" checked={replace} onChange={e=>setReplace(e.target.checked)}/>Configurează SMTP pe serverul aprobat · {config.host}</label>:
            <p className="text-slate-600">Poți configura orice furnizor în panoul PocketBase sau poți seta ACCOUNT_SMTP_HOST pe server pentru a introduce datele aici.</p>}
          {replace && <div className="grid gap-3 sm:grid-cols-2">
            <label>Port<select name="port" defaultValue={[465,587,2525].includes(config.port)?config.port:587} className={field}><option value="587">587 · STARTTLS</option><option value="465">465 · TLS</option><option value="2525">2525 · STARTTLS</option></select></label>
            <label>Utilizator SMTP<input required name="username" autoComplete="off" defaultValue={config.username} className={field}/></label>
            <label className="sm:col-span-2">Parolă SMTP sau cheie SMTP<input required type="password" autoComplete="new-password" name="password" className={field}/></label>
          </div>}
          <button className={button} disabled={!config.url||(!replace&&!config.smtp)}>{config.enabled?'Salvează configurarea':'Activează serviciul'}</button>
        </fieldset>
      </form>
      {config.enabled && config.editable && <div className="space-y-4 border-t pt-4">
        <form className="flex flex-wrap items-end gap-3" onSubmit={e=>{e.preventDefault();void run('test',e.currentTarget);}}>
          <label className="min-w-0 flex-1 font-semibold">Destinatar de test<input type="email" name="to" className={field} required placeholder="Adresa ta reală"/></label>
          <button className={button} disabled={busy}>Trimite test</button>
        </form>
        <p>Mesajul verifică livrarea. Linkul demonstrativ nu confirmă contul.</p>
        <button className="font-semibold text-red-700" disabled={busy} onClick={()=>run('disable')}>Oprește e-mailurile pentru conturi</button>
      </div>}
    </div>}
    {busy && <p role="status">Se procesează…</p>}
    {message && <p role="status" className="rounded-lg bg-emerald-50 p-3">{message}</p>}
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3">{error}</p>}
  </section>;
}
