"use client";
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {ArrowLeft,Mail,Send,RotateCcw} from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import {useAuth} from '@/context/AuthProvider';
import pb from '@/lib/pocketbase';
import {defaults,kinds,titles,parseDesign,renderMail,type Kind,type Design} from '@/lib/mailDesign';
import type {designInfo} from '@/lib/server/accountMail';

type Config=Awaited<ReturnType<typeof designInfo>>;
const card='rounded-2xl border border-slate-200 bg-white p-5 shadow-sm';
const button='inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold disabled:opacity-50';
async function request(body?:object,signal?:AbortSignal){
  const res=await fetch('/api/admin/account-mail?view=design',{
    method:body?'POST':'GET',cache:'no-store',signal,
    headers:{Authorization:'Bearer '+pb.authStore.token,'Content-Type':'application/json'},
    body:body?JSON.stringify(body):undefined
  });
  const result=await res.json();
  if(!res.ok)throw Error(result.error||'Configurare indisponibilă.');
  return result;
}
function Editor({verified}:{verified:boolean}){
  const [config,setConfig]=useState<Config>();
  const [draft,setDraft]=useState<Design>(defaults);
  const [kind,select]=useState<Kind>(kinds[0]);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const [error,setError]=useState('');
  useEffect(()=>{
    const controller=new AbortController();
    request(undefined,controller.signal).then(data=>{
      if(!controller.signal.aborted){setConfig(data);setDraft(data.design);}
    }).catch(e=>{if(!controller.signal.aborted)setError(e.message);});
    return ()=>controller.abort();
  },[]);
  const dirty=!!config&&JSON.stringify(draft)!==JSON.stringify(config.design);
  useEffect(()=>{
    if(!dirty)return;
    const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true;};
    window.addEventListener('beforeunload',warn);
    return ()=>window.removeEventListener('beforeunload',warn);
  },[dirty]);
  if(!config)return <p role="status">{error||'Citesc șabloanele…'}</p>;
  let preview,invalid='';
  try{preview=renderMail(parseDesign(draft),kind,config.brand,'',true);}
  catch(e){invalid=e instanceof Error?e.message:'Verifică formularul.';}
  const row=draft[kind];
  const change=(patch:Partial<Design>)=>{setDraft({...draft,...patch});setNotice('');setError('');};
  const field=(label:string,key:keyof typeof row|'logo'|'signature'|'contact'|'company',maxLength:number,lines=0)=>{
    const props={value:key in row?row[key as keyof typeof row]:draft[key as 'logo'|'signature'|'contact'|'company'],maxLength,
      className:'mt-1 w-full rounded-lg border border-slate-300 p-2.5 font-normal',
      onChange:(e:React.ChangeEvent<HTMLInputElement|HTMLTextAreaElement>)=>change(key in row?{[kind]:{...row,[key]:e.target.value}}:{[key]:e.target.value})};
    return <label className="block text-sm font-medium">{label}{lines?<textarea rows={lines} {...props}/>:<input {...props}/>}</label>;
  };
  async function submit(action:'save'|'test'){
    if(!config?.ready||busy||!window.confirm(action==='save'?'Actualizezi cele trei mesaje pentru întreaga firmă?':'Trimiți un exemplu din șablonul salvat către adresa ta verificată?'))return;
    setBusy(true);setError('');setNotice('');
    try{
      await request({action,kind,revision:config.revision,design:action==='save'?draft:undefined});
      if(action==='save'){
        const data=await request();setConfig(data);setDraft(data.design);
      }
      setNotice(action==='save'?'Șabloanele au fost salvate.':'Mesaj de test trimis. Linkul este demonstrativ.');
    }catch(e){setError(e instanceof Error?e.message:'Verifică starea serviciului.');}
    finally{setBusy(false);}
  }
  return <>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="flex items-center gap-3 text-2xl font-semibold"><Mail/>Personalizare e-mailuri</h1>
      <Link href="/admin/securitate" className="text-sm text-indigo-700">Expeditor și configurare SMTP</Link>
    </div>
    <p className="text-sm text-slate-600">Previzualizarea este locală. Salvarea modifică mesajele pentru toate conturile de pe serverul PocketBase conectat.</p>
    {!config.ready&&<p className="rounded-xl bg-amber-50 p-4">Previzualizare disponibilă. Pentru salvare, activează e-mailurile pentru conturi și verifică adresa publică a aplicației în Securitate și autentificare.</p>}
    <div className="grid items-start gap-5 xl:grid-cols-2">
      <fieldset disabled={busy} className="min-w-0 space-y-4">
        <section className={card+' space-y-3'}>
          <h2 className="font-semibold">Identitatea firmei · {config.brand}</h2>
          {field('Numele afișat în mesaje (opțional)','company',80)}
          <p className="text-xs text-slate-600">Când câmpul este gol, se folosește numele expeditorului. Adresa și contul SMTP rămân neschimbate.</p>
          {field('Logo public HTTPS (opțional)','logo',1000)}
          <label className="flex items-center gap-3 text-sm font-medium">Culoare accent<input type="color" value={draft.color} onChange={e=>change({color:e.target.value})}/>{draft.color}</label>
          {field('Semnătură','signature',200,2)}{field('Date de contact','contact',160)}
        </section>
        <section className={card+' space-y-3'}>
          <div className="flex flex-wrap gap-2">{kinds.map(k=><button key={k} aria-pressed={kind===k} className={button+(kind===k?' bg-indigo-50 text-indigo-800':'')} onClick={()=>{select(k);setNotice('');}}>{titles[k]}</button>)}</div>
          <p className="text-sm text-slate-600">Folosește {'{firma}'} pentru companie și {'{nume}'} pentru numele destinatarului. În subiect este permisă doar firma. Linkul securizat se adaugă automat.</p>
          {field('Subiect','subject',140)}{field('Titlu','title',100)}{field('Mesaj','body',900,5)}{field('Text buton','button',48)}
          <button className={button} onClick={()=>change({[kind]:defaults()[kind]})}><RotateCcw size={15}/>Restabilește mesajul implicit</button>
        </section>
      </fieldset>
      <section className={card+' space-y-4 xl:sticky xl:top-6'}>
        <h2 className="font-semibold">Previzualizare {dirty?'· modificări nesalvate':''}</h2>
        {preview?<><p className="break-words text-sm">{preview.subject}</p>
          <iframe title="Previzualizare e-mail" sandbox="" referrerPolicy="no-referrer" className="h-[45vh] w-full rounded-xl border" srcDoc={'<meta name="referrer" content="no-referrer"><style>body{margin:0}</style>'+preview.body}/></>:<p role="alert">{invalid}</p>}
        <div className="flex flex-wrap gap-2">
          <button className={button+' bg-indigo-700 text-white'} disabled={!dirty||busy||!preview||!config.ready} onClick={()=>submit('save')}>Salvează toate mesajele</button>
          <button className={button} disabled={dirty||busy||!verified||!config.ready} onClick={()=>submit('test')}><Send size={15}/>Trimite-mi un test</button>
          <button className={button} disabled={busy} onClick={()=>{if(window.confirm('Restabilești toate textele și aspectul implicit în editor?'))change(defaults());}}>Restabilește tot</button>
          {dirty&&<button className={button} disabled={busy} onClick={()=>change(config.design)}>Renunță la modificări</button>}
        </div>
        <p className="text-xs text-slate-600">{verified?'Testul folosește mesajul selectat după salvare și ajunge doar la adresa ta verificată.':'Verifică adresa în Contul meu pentru a primi teste.'}</p>
        <p role="status" className={error?'text-red-700':'text-emerald-800'}>{busy?'Se procesează…':error||notice}</p>
      </section>
    </div>
  </>;
}
export default function EmailPage(){
  const {isAdmin,isLoading,user}=useAuth();
  return <div className="min-h-dvh bg-slate-50 text-slate-900"><Sidebar/><main className="mx-auto max-w-6xl space-y-5 px-4 pb-10 pt-16 sm:p-8">
    <Link href="/admin" className="inline-flex items-center gap-2 text-sm text-indigo-700"><ArrowLeft size={16}/>Administrare</Link>
    {!isLoading&&(isAdmin&&user?.id?<Editor key={user.id} verified={!!user.verified}/>:<p>Acces rezervat administratorilor.</p>)}
  </main></div>;
}
