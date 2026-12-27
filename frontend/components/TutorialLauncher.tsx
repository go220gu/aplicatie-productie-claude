"use client";
import {useCallback,useEffect,useRef,useState,type RefObject} from 'react';
import {createPortal} from 'react-dom';
import {CircleHelp,X} from 'lucide-react';
import GuidedTour from './GuidedTour';
import {findTourElement,hasOtherTourDialog} from '@/lib/guidedTourDom';
import {localTutorialProgress,requestTutorialProgress} from '@/lib/guidedToursClient';
import {normalizeTutorialProgress,tutorialStorageKey,type TourDefinition,type TutorialAction} from '@/lib/guidedTours';

function TutorialInvitation({anchor,title,message,onStart,onLater,onRetry,allowParentDialog=false}:{anchor:RefObject<HTMLButtonElement|null>;title:string;message?:string;onStart:()=>void;onLater:()=>void;onRetry?:()=>void;allowParentDialog?:boolean}){
  const [position,setPosition]=useState<{left:number;top:number;width:number}|null>(null);
  useEffect(()=>{
    let frame=0;const measure=()=>{frame=0;const rect=anchor.current?.getBoundingClientRect(),parent=allowParentDialog?anchor.current?.closest<HTMLElement>('[aria-modal="true"]'):null;if(!rect||hasOtherTourDialog(null,parent)){setPosition(null);return;}const width=Math.min(300,innerWidth-24),value={left:Math.max(12,Math.min(innerWidth-width-12,rect.right-width)),top:Math.max(12,Math.min(innerHeight-190,rect.bottom+10)),width};setPosition(previous=>JSON.stringify(previous)===JSON.stringify(value)?previous:value);};
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure);};schedule();
    const observer=new MutationObserver(records=>{if(records.some(record=>!(record.target as Element).closest?.('[data-tour-invitation]')))schedule();});
    observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-modal','hidden','open']});
    window.addEventListener('resize',schedule);window.addEventListener('scroll',schedule,true);
    return()=>{cancelAnimationFrame(frame);observer.disconnect();window.removeEventListener('resize',schedule);window.removeEventListener('scroll',schedule,true);};
  },[anchor,allowParentDialog]);
  if(!position)return null;
  return createPortal(<aside data-tour-invitation role="region" aria-label={title} className="fixed z-[10055] rounded-xl border border-indigo-200 bg-white p-4 text-slate-800 shadow-xl" style={position}>
    <button type="button" aria-label="Ascunde invitația la ghid" onClick={onLater} className="absolute right-2 top-2 rounded p-1 text-slate-400 hover:bg-slate-100"><X size={15}/></button>
    <h2 className="pr-4 text-sm font-semibold">{message?'Ghidul rămâne disponibil':title}</h2>
    <p role={message?'status':undefined} className="mt-2 text-xs leading-relaxed text-slate-600">{message||'Vrei un tur rapid? Îți arătăm zonele principale, fără să modificăm datele. Poți relua ghidul oricând din ?.'}</p>
    <div className="mt-3 flex flex-wrap items-center gap-2"><button type="button" onClick={onStart} className="min-h-9 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white">{message?'Deschide ghidul':'Începe'}</button>{message&&onRetry?<button type="button" onClick={onRetry} className="min-h-9 rounded-lg border px-3 text-xs">Reîncearcă sincronizarea</button>:<button type="button" onClick={onLater} className="min-h-9 rounded-lg px-2 text-xs text-slate-500">Mai târziu</button>}</div>
  </aside>,document.body);
}

// „Mai târziu” la un ghid oprește invitațiile și pe celelalte pagini; semnul ? rămâne disponibil peste tot.
const cheieAmanate=(userId:string)=>`ghiduri-amanate:${userId}`;
const ghiduriAmanate=(userId:string)=>{try{return localStorage.getItem(cheieAmanate(userId))==='1';}catch{return false;}};

export default function TutorialLauncher({tour,userId,enabled,anchorSelector,autoOffer=true,allowParentDialog=false}:{tour:TourDefinition;userId:string;enabled:boolean;anchorSelector?:string;autoOffer?:boolean;allowParentDialog?:boolean}){
  const button=useRef<HTMLButtonElement>(null);
  const [host,setHost]=useState<HTMLElement|null>(null);
  const [parentDialog,setParentDialog]=useState<HTMLElement|null>(null);
  const [state,setState]=useState({owner:userId,open:false,offer:false,message:'',pending:null as TutorialAction|null});
  const owner=state.owner===userId;
  useEffect(()=>{
    if(!anchorSelector||!enabled||!userId)return;
    let frame=0;const measure=()=>{frame=0;const next=findTourElement([anchorSelector]);setHost(previous=>previous===next?previous:next);};
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure);};schedule();
    const observer=new MutationObserver(schedule);observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
    window.addEventListener('resize',schedule);
    return()=>{cancelAnimationFrame(frame);observer.disconnect();window.removeEventListener('resize',schedule);};
  },[anchorSelector,enabled,userId]);
  useEffect(()=>{
    if(!enabled||!userId)return;
    let canceled=false;
    void requestTutorialProgress(userId,tour.id).then(progress=>{
      if(!canceled)setState(previous=>({owner:userId,open:previous.owner===userId&&previous.open,offer:autoOffer&&!ghiduriAmanate(userId)&&!progress.dismissed&&!(previous.owner===userId&&previous.open),message:'',pending:null}));
    }).catch(()=>{if(!canceled)setState(previous=>previous.owner===userId?previous:{owner:userId,open:false,offer:false,message:'',pending:null});});
    const storage=(event:StorageEvent)=>{if(event.key===tutorialStorageKey(userId,tour.id)&&localTutorialProgress(userId,tour.id).dismissed)setState(previous=>previous.owner===userId?{...previous,offer:false}:previous);};
    window.addEventListener('storage',storage);
    return()=>{canceled=true;window.removeEventListener('storage',storage);};
  },[enabled,userId,tour.id,autoOffer]);
  const remember=useCallback((action:TutorialAction)=>{
    const previous=localTutorialProgress(userId,tour.id),progress=normalizeTutorialProgress({dismissed:true,completed:previous.completed||action==='complete'});
    try{localStorage.setItem(tutorialStorageKey(userId,tour.id),JSON.stringify(progress));}catch{/* No local storage is required for the guide. */}
    setState({owner:userId,open:false,offer:false,message:'',pending:null});
    void requestTutorialProgress(userId,tour.id,action).catch(()=>setState(previous=>previous.owner===userId?{...previous,message:'Parcurgerea este memorată pe acest dispozitiv, dar nu a putut fi sincronizată cu celelalte calculatoare.',pending:action}:previous));
  },[userId,tour.id]);
  const finish=useCallback((complete:boolean)=>remember(complete?'complete':'dismiss'),[remember]);
  const start=()=>{
    const parent=allowParentDialog?button.current?.closest<HTMLElement>('[aria-modal="true"]'):null;
    if(hasOtherTourDialog(null,parent)){setState({owner:userId,open:false,offer:false,message:'Închide fereastra deschisă, apoi apasă din nou pe ? pentru a porni ghidul.',pending:null});return;}
    setParentDialog(parent||null);
    setState({owner:userId,open:true,offer:false,message:'',pending:null});
  };
  if(!enabled||!userId)return null;
  const helpButton=<button ref={button} data-tour-help type="button" aria-label={tour.title} title={`${tour.title} · poate fi reluat oricând`} className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-indigo-200 bg-white text-indigo-600 hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-indigo-500" onClick={start}><CircleHelp size={17}/></button>;
  return <>
    {anchorSelector?host&&createPortal(helpButton,host):helpButton}
    {owner&&!state.open&&(state.offer||state.message)&&<TutorialInvitation anchor={button} title={tour.title} message={state.message} onStart={start} onLater={()=>state.message?setState(previous=>({...previous,message:'',pending:null})):remember('dismiss')} onRetry={state.pending?()=>remember(state.pending!):undefined} allowParentDialog={allowParentDialog}/>}
    {owner&&state.open&&<GuidedTour key={`${userId}:${tour.id}:${tour.version}`} tour={tour} onFinish={finish} parentDialog={parentDialog}/>}
  </>;
}
