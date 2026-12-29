"use client";
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Bluetooth,BluetoothConnected,Copy,Plus,Trash2,X} from 'lucide-react';
import type {PhotoDimension} from '@/lib/surveyJobs';
import {esteMasurata,valoareScrisa} from '@/lib/surveyRuler';
import {conecteazaRuleta,deconecteazaRuleta,iosFaraRuleta,stareRuleta,urmaresteRuleta} from '@/lib/ruletaBluetooth';
export function useRuleta(){const [stare,setStare]=useState(stareRuleta());useEffect(()=>urmaresteRuleta(setStare),[]);return stare;}
export function RulerConnectButton({className,onError}:{className:string;onError:(text:string)=>void}){
  const {stare,nume}=useRuleta(),conectata=stare==='conectata',[ghid,setGhid]=useState(false);
  return <><button type="button" title={conectata?`${nume} · apasă pentru deconectare`:undefined} disabled={stare==='se_conecteaza'} className={className+(conectata?' !border-emerald-500 !text-emerald-300':'')} onClick={()=>{onError('');if(conectata)deconecteazaRuleta();else if(iosFaraRuleta())setGhid(true);else void conecteazaRuleta().catch(e=>onError((e as Error).message));}}>{conectata?<BluetoothConnected size={18}/>:<Bluetooth size={18}/>}{conectata?'Ruletă conectată':stare==='se_conecteaza'?'Se conectează…':stare==='pierduta'?'Reconectează ruleta':'Conectează ruleta'}</button>{ghid&&createPortal(<GhidRuletaIos onClose={()=>setGhid(false)}/>,document.body)}</>;
}
/** Safari nu are Bluetooth pentru pagini web; două programe gratuite îl adaugă, iar aplicația rămâne aceeași. */
function GhidRuletaIos({onClose}:{onClose:()=>void}){
  const [copiat,setCopiat]=useState(false),sigur=window.isSecureContext,adresa=window.location.href,fereastra=useRef<HTMLDialogElement>(null);
  // Modul foto este el însuși o fereastră modală: numai alta, deschisă după ea, ajunge deasupra.
  useEffect(()=>{const d=fereastra.current;d?.showModal();return()=>d?.close();},[]);
  const legatura='font-semibold text-indigo-700 underline';
  return <dialog ref={fereastra} aria-label="Ruleta pe iPhone și iPad" className="m-auto max-h-[88dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-xl bg-white p-0 text-sm text-slate-700 shadow-2xl backdrop:bg-slate-950/60" onCancel={e=>{e.preventDefault();e.stopPropagation();onClose();}} onKeyDown={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();if(e.target===e.currentTarget)onClose();}}><div className="space-y-4 p-5">
    <div className="flex items-start justify-between gap-3"><div><h2 className="text-base font-semibold text-slate-900">Ruleta pe iPhone și iPad</h2><p className="mt-1">Apple nu lasă Safari să vorbească direct cu aparatele Bluetooth. Instalează o singură dată un program ajutător gratuit; Craftelis rămâne la fel.</p></div><button autoFocus type="button" aria-label="Închide" className="rounded p-2 hover:bg-slate-100" onClick={onClose}><X size={18}/></button></div>
    {!sigur&&<p role="alert" className="rounded-lg bg-amber-50 p-3 text-amber-900">Acum ai deschis aplicația printr-o adresă fără https. Ruleta merge numai prin adresa https a firmei; cere-o administratorului.</p>}
    <section className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4"><h3 className="font-semibold text-slate-900">Varianta 1: rămâi în Safari</h3><ol className="mt-2 list-decimal space-y-1.5 pl-5"><li>Instalează <a className={legatura} href="https://apps.apple.com/app/id6761301368" target="_blank" rel="noopener noreferrer">beacio</a> din App Store.</li><li>În Safari, din meniul paginii aflat lângă adresă, deschide extensiile și pornește beacio.</li><li>Permite-i accesul la adresa Craftelis și reîncarcă pagina.</li><li>Apasă din nou „Conectează ruleta” și alege ruleta SOLA din listă.</li></ol></section>
    <section className="rounded-xl border border-slate-200 p-4"><h3 className="font-semibold text-slate-900">Varianta 2: browserul Bluefy</h3><p className="mt-1">Potrivită dacă extensia nu se instalează, de exemplu pe un iPad mai vechi.</p><ol className="mt-2 list-decimal space-y-1.5 pl-5"><li>Instalează <a className={legatura} href="https://apps.apple.com/app/id1492822055" target="_blank" rel="noopener noreferrer">Bluefy</a> din App Store.</li><li><button type="button" className={legatura} onClick={()=>void navigator.clipboard?.writeText(adresa).then(()=>setCopiat(true)).catch(()=>{})}>{copiat?'Adresa a fost copiată':'Copiază adresa acestei pagini'}</button> și deschide-o în Bluefy.</li><li>Intră în cont și apasă „Conectează ruleta”.</li></ol></section>
    <p className="text-xs text-slate-500">Programele sunt făcute de alte firme și pot vedea pagina în care le folosești. Dă-le acces numai la adresa Craftelis și închide aplicația SOLA înainte de conectare. Fără ele, poți scrie cotele de mână.</p>
  </div></dialog>;
}
/** Banda se citește live; valoarea intră în legendă numai când o confirmi. */
export function RulerLive({litera,onPune}:{litera?:string;onPune:(mm:number)=>void}){
  const {viu}=useRuleta();if(viu===null)return null;
  return <div className="flex shrink-0 items-center gap-3 bg-slate-800 px-3 py-2"><span className="min-w-0 flex-1 text-xs text-slate-300">Banda arată <strong className="text-xl tabular-nums text-white">{viu}</strong> mm</span><button type="button" disabled={!litera||!viu} className="min-h-11 rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white disabled:opacity-40" onClick={()=>onPune(viu)}>{litera?`Pune la ${litera}`:'Alege o literă'}</button></div>;
}
/** Ce a trimis ruleta, când mesajul nu poate fi citit ca măsurătoare. */
export function RulerRawLog(){
  const {jurnal}=useRuleta(),[copiat,setCopiat]=useState(false);if(!jurnal.length)return null;
  return <div className="flex shrink-0 items-center gap-2 bg-slate-800 px-3 py-2 text-xs"><span className="min-w-0 flex-1">Ruleta a trimis un mesaj necunoscut: <code className="break-all text-amber-200">{jurnal.at(-1)}</code></span><button type="button" className="flex shrink-0 items-center gap-1 rounded border border-slate-500 px-2 py-2" onClick={()=>void navigator.clipboard.writeText(jurnal.join('\n')).then(()=>setCopiat(true))}><Copy size={14}/>{copiat?'Copiat':'Copiază jurnalul'}</button></div>;
}
type Camp='name'|'notes';
function Rand({cota,aleasa,scrie,onAlege,onValoare,onText}:{cota:PhotoDimension;aleasa:boolean;scrie:boolean;onAlege:()=>void;onValoare:(mm:number,urmatoarea:boolean)=>void;onText:(camp:Camp,text:string)=>void}){
  const [text,setText]=useState<string|null>(null),[deschis,setDeschis]=useState<Camp|''>(''),[scris,setScris]=useState(''),rand=useRef<HTMLDivElement>(null),valoare=useRef<HTMLInputElement>(null);
  useEffect(()=>{if(!aleasa)return;rand.current?.scrollIntoView({block:'nearest'});if(scrie){valoare.current?.focus({preventScroll:true});valoare.current?.select();}},[aleasa,scrie]);
  const gresit=text!==null&&(valoareScrisa(text)===null||!cota.quick&&!text.trim());
  const pune=(urmatoarea:boolean)=>{const mm=text===null?cota.value:gresit?null:valoareScrisa(text);if(mm===null)return;setText(null);if(mm!==cota.value||urmatoarea&&mm>0)onValoare(mm,urmatoarea&&mm>0);};
  const buton=(camp:Camp,nume:string)=><button type="button" aria-label={`${nume} pentru cota ${cota.letter}`} className={`flex min-h-10 min-w-0 flex-1 items-center gap-1 rounded border px-2 text-left text-xs ${cota[camp]?'border-transparent text-slate-800':'border-dashed border-slate-300 text-slate-600'}`} onClick={()=>{setScris(cota[camp]||'');setDeschis(camp);}}>{cota[camp]?<span className="line-clamp-2 break-words">{cota[camp]}</span>:<><Plus size={14} className="shrink-0"/>{nume}</>}</button>;
  const inchide=()=>{if(deschis&&scris.trim()!==(cota[deschis]||''))onText(deschis,scris.trim());setDeschis('');};
  return <div ref={rand} data-ruler-row={cota.id} className={`border-t border-slate-200 px-2 py-1.5 ${aleasa?'bg-amber-100':''}`}>
    <div className="flex items-center gap-2"><button type="button" aria-label={`Alege cota ${cota.letter}`} aria-pressed={aleasa} className={`h-10 w-10 shrink-0 rounded font-bold ${esteMasurata(cota)?'bg-indigo-50 text-indigo-700':'border border-dashed border-slate-400 text-slate-600'}`} onClick={onAlege}>{cota.letter}</button>
      <label className="relative w-28 shrink-0"><span className="sr-only">Cota {cota.letter} în milimetri</span><input ref={valoare} inputMode="decimal" enterKeyHint="next" autoComplete="off" maxLength={12} placeholder="—" aria-invalid={gresit} value={text??(cota.value?String(cota.value).replace('.',','):'')} onFocus={()=>{if(!aleasa)onAlege();}} onChange={e=>setText(e.target.value)} onBlur={()=>{if(gresit)setText(null);else pune(false);}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();pune(true);}}} className={`h-10 w-full rounded border bg-white pl-2 pr-8 text-base font-semibold text-slate-900 ${gresit?'border-red-500':'border-slate-300'}`}/><span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-slate-500">mm</span></label>
      {buton('name','Denumire')}{buton('notes','Observații')}</div>
    {deschis&&<form className="mt-1.5 flex gap-2" onSubmit={e=>{e.preventDefault();inchide();}}><input autoFocus aria-label={`${deschis==='name'?'Denumirea':'Observațiile'} cotei ${cota.letter}`} required={deschis==='name'&&!cota.quick} maxLength={deschis==='name'?120:1000} value={scris} onChange={e=>setScris(e.target.value)} className="h-10 min-w-0 flex-1 rounded border border-slate-300 px-2 text-base text-slate-900"/><button type="submit" className="rounded bg-indigo-600 px-3 text-sm font-semibold text-white">Salvează</button></form>}
  </div>;
}
export function RulerLegend({cote,aleasa,scrie,onClose,...actiuni}:{cote:PhotoDimension[];aleasa:string;scrie:boolean;onClose:()=>void;onAlege:(id:string)=>void;onValoare:(id:string,mm:number,urmatoarea:boolean)=>void;onText:(id:string,camp:Camp,text:string)=>void;onSterge:(id:string)=>void}){
  const curenta=cote.find(d=>d.id===aleasa);
  return <div aria-label="Legenda modului ruletă" className="max-h-[42dvh] shrink-0 overflow-auto border-t border-slate-600 bg-white text-slate-900"><div className="sticky top-0 z-10 flex items-center justify-between bg-slate-100 px-3 py-2 text-xs font-semibold"><span>Legendă · {cote.filter(esteMasurata).length} din {cote.length} măsurate</span><span className="flex items-center gap-3">{curenta?.quick&&<button type="button" aria-label={`Șterge cota ${curenta.letter}`} className="flex items-center gap-1 p-1 text-red-700" onClick={()=>actiuni.onSterge(curenta.id)}><Trash2 size={14}/>Șterge {curenta.letter}</button>}<button type="button" aria-label="Închide legenda" className="p-1" onClick={onClose}><X size={15}/></button></span></div>
    {cote.map(d=><Rand key={d.id} cota={d} aleasa={d.id===aleasa} scrie={scrie} onAlege={()=>actiuni.onAlege(d.id)} onValoare={(mm,u)=>actiuni.onValoare(d.id,mm,u)} onText={(c,t)=>actiuni.onText(d.id,c,t)}/>)}</div>;
}
