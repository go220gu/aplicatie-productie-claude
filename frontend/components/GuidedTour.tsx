"use client";
import {useEffect,useId,useMemo,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {ArrowLeft,ArrowRight,Check,X} from 'lucide-react';
import Link from 'next/link';
import {CAPITOL_GHID} from '@/lib/ghid';
import {cuDetalii} from '@/lib/detaliiGhiduri';
import {placeTourCard,tourArrow,type TourDefinition,type TourRect} from '@/lib/guidedTours';
import {findTourElement,hasOtherTourDialog,visibleTourRect} from '@/lib/guidedTourDom';

export default function GuidedTour({tour:ghid,onFinish,parentDialog}:{tour:TourDefinition;onFinish:(complete:boolean)=>void;parentDialog?:HTMLElement|null}){
  const tour=useMemo(()=>cuDetalii(ghid),[ghid]);
  const [index,setIndex]=useState(0),[missing,setMissing]=useState(false);
  const [layout,setLayout]=useState<{target:TourRect|null;width:number;height:number;cardWidth:number;cardHeight:number}>({target:null,width:innerWidth,height:innerHeight,cardWidth:420,cardHeight:250});
  const root=useRef<HTMLDivElement>(null),card=useRef<HTMLDivElement>(null),scrolls=useRef(new Map<HTMLElement,{left:number;top:number}>());
  const titleId=useId(),descriptionId=useId(),arrowId=useId().replaceAll(':','');
  const steps=tour.steps.filter(step=>findTourElement(step.selectors)),step=steps[Math.min(index,Math.max(0,steps.length-1))];
  const last=index>=steps.length-1;
  const next=()=>{if(last)onFinish(true);else setIndex(value=>value+1);};
  useEffect(()=>{
    const previous=document.activeElement as HTMLElement|null,overflow=document.body.style.overflow,position={x:scrollX,y:scrollY};
    const remembered=scrolls.current;
    document.body.style.overflow='hidden';
    card.current?.focus({preventScroll:true});
    return()=>{document.body.style.overflow=overflow;remembered.forEach((value,element)=>element.scrollTo({...value,behavior:'instant'}));window.scrollTo({left:position.x,top:position.y,behavior:'instant'});if(previous?.isConnected)previous.focus({preventScroll:true});};
  },[]);
  useEffect(()=>{
    let frame=0;
    const measure=()=>{
      frame=0;if(hasOtherTourDialog(root.current,parentDialog)){onFinish(false);return;}
      const target=step&&findTourElement(step.selectors),rect=target?visibleTourRect(target):null;
      const box=card.current?.getBoundingClientRect();
      setMissing(!target);
      const value={target:rect,width:innerWidth,height:innerHeight,cardWidth:Math.min(innerHeight<420?340:420,innerWidth-24),cardHeight:box?.height||250};
      setLayout(previous=>JSON.stringify(previous)===JSON.stringify(value)?previous:value);
    };
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure);};
    const target=step&&findTourElement(step.selectors);
    if(target){
      for(let element:HTMLElement|null=target;element;element=element.parentElement)if(!scrolls.current.has(element))scrolls.current.set(element,{left:element.scrollLeft,top:element.scrollTop});
      target.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
    }
    schedule();
    const resize=new ResizeObserver(schedule);if(target)resize.observe(target);if(card.current)resize.observe(card.current);
    const mutations=new MutationObserver(records=>{if(records.some(record=>!root.current?.contains(record.target)))schedule();});
    mutations.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class','style','hidden','aria-modal','open']});
    window.addEventListener('resize',schedule);window.addEventListener('scroll',schedule,true);window.visualViewport?.addEventListener('resize',schedule);
    return()=>{cancelAnimationFrame(frame);resize.disconnect();mutations.disconnect();window.removeEventListener('resize',schedule);window.removeEventListener('scroll',schedule,true);window.visualViewport?.removeEventListener('resize',schedule);};
  },[step,onFinish,parentDialog]);
  useEffect(()=>{
    const key=(event:KeyboardEvent)=>{
      if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();onFinish(false);}
      else if(event.key==='ArrowRight'){event.preventDefault();event.stopImmediatePropagation();next();}
      else if(event.key==='ArrowLeft'){event.preventDefault();event.stopImmediatePropagation();setIndex(value=>Math.max(0,value-1));}
      else if(event.key==='Tab'){
        const items=[...root.current?.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],[tabindex="0"]')||[]];
        if(!items.length)return;
        const first=items[0],last=items.at(-1)!;
        if(event.shiftKey&&(document.activeElement===first||document.activeElement===card.current)){event.preventDefault();last.focus();}
        else if(!event.shiftKey&&(document.activeElement===last||!root.current?.contains(document.activeElement))){event.preventDefault();first.focus();}
      }
    };
    window.addEventListener('keydown',key,true);return()=>window.removeEventListener('keydown',key,true);
  });
  const target=layout.target;
  const shortScreen=layout.height<420;
  const panel=target?placeTourCard(target,{width:layout.width,height:layout.height},{width:layout.cardWidth,height:layout.cardHeight}):{x:Math.max(12,(layout.width-layout.cardWidth)/2),y:Math.max(12,(layout.height-layout.cardHeight)/2),width:layout.cardWidth,height:layout.cardHeight};
  const hole=target?`M ${target.x} ${target.y} h ${target.width} v ${target.height} h ${-target.width} Z`:'';
  const arrow=target?tourArrow(target,panel):'';
  return createPortal(<div ref={root} data-guided-tour={tour.id} data-shortcut-capture="true" role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descriptionId} className="fixed inset-0 z-[10055] isolate text-white" style={{touchAction:'none'}}>
    <svg aria-hidden="true" className="absolute inset-0 h-full w-full" viewBox={`0 0 ${layout.width} ${layout.height}`} preserveAspectRatio="none">
      <defs><marker id={arrowId} markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto"><path d="M 1 1 L 8 5 L 1 9" fill="none" stroke="#fbbf24" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></marker></defs>
      <path d={`M 0 0 H ${layout.width} V ${layout.height} H 0 Z ${hole}`} fill="#020617" fillOpacity=".83" fillRule="evenodd"/>
      {target&&<rect data-tour-highlight x={target.x} y={target.y} width={target.width} height={target.height} rx="5" fill="none" stroke="#fbbf24" strokeWidth="2" style={{filter:'drop-shadow(0 0 8px #fbbf2466)'}}/>}
      {arrow&&<path d={arrow} fill="none" stroke="#fbbf24" strokeWidth="2" strokeLinecap="round" markerEnd={`url(#${arrowId})`}/>}
    </svg>
    <div ref={card} tabIndex={-1} data-tour-card className={'fixed overflow-y-auto overscroll-contain rounded-2xl border border-white/15 bg-slate-950/95 shadow-2xl outline-none '+(shortScreen?'p-3':'p-4 sm:p-5')} style={{left:panel.x,top:panel.y,width:panel.width,maxHeight:Math.max(120,layout.height-24),touchAction:'pan-y'}}>
      <div className={shortScreen?'absolute right-2 top-2':'mb-3 flex items-center justify-between gap-3'}>{!shortScreen&&<span className="text-[10px] font-semibold uppercase tracking-[.15em] text-slate-400">{tour.title}</span>}<button type="button" aria-label="Închide ghidul" title="Închide · Esc" className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white" onClick={()=>onFinish(false)}><X size={17}/></button></div>
      <p className="mb-1 text-[11px] font-semibold text-amber-300">{steps.length?`${Math.min(index+1,steps.length)} / ${steps.length}`:'Ghid'}</p>
      <h2 id={titleId} className={'font-semibold leading-tight text-amber-300 '+(shortScreen?'pr-7 text-base':'text-lg')}>{missing||!step?'Elementele ghidului nu mai sunt vizibile':step.title}</h2>
      <p id={descriptionId} aria-live="polite" className={'leading-relaxed text-slate-100 '+(shortScreen?'mt-2 text-xs':'mt-3 text-sm')}>{missing||!step?'Elementele acestei pagini nu mai sunt vizibile. Poți închide și relua ghidul din butonul ?.':step.description}</p>
      {!!step?.points?.length&&!missing&&<ul data-tour-points className={'space-y-1.5 leading-relaxed text-slate-300 '+(shortScreen?'mt-2 text-xs':'mt-3 text-[13px]')}>{step.points.map(punct=><li key={punct} className="flex gap-2"><span aria-hidden="true" className="mt-[.55em] h-1 w-1 shrink-0 rounded-full bg-amber-300"/><span>{punct}</span></li>)}</ul>}
      {step?.tip&&!missing&&!shortScreen&&<p className="mt-3 border-l-2 border-indigo-400 pl-3 text-xs leading-relaxed text-slate-400">{step.tip}</p>}
      <div className={'flex items-center justify-between gap-3 border-t border-white/10 pt-3 '+(shortScreen?'mt-3':'mt-5')}><button type="button" disabled={!index} aria-label="Pasul anterior" onClick={()=>setIndex(value=>value-1)} className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-xs text-slate-300 hover:bg-white/10 disabled:opacity-30"><ArrowLeft size={15}/>Înapoi</button><button type="button" aria-label={last?'Termină ghidul':'Pasul următor'} onClick={missing||!step?()=>onFinish(false):next} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-amber-300 px-3 text-sm font-semibold text-slate-950 hover:bg-amber-200">{last?<Check size={16}/>:null}{missing||!step?'Închide':last?'Am înțeles':'Următorul'}{!last&&<ArrowRight size={16}/>}</button></div>
      {last&&CAPITOL_GHID[tour.id]&&<Link href={`/ghid?capitol=${CAPITOL_GHID[tour.id]}`} prefetch={false} onClick={()=>onFinish(true)} className="mt-2 block rounded-lg py-1 text-center text-xs font-semibold text-indigo-300 hover:text-white">Citește capitolul complet din Ghidul aplicației</Link>}
      {!shortScreen&&<p className="mt-2 hidden text-center text-[10px] text-slate-500 sm:block">← → pentru navigare · Esc pentru închidere</p>}
    </div>
  </div>,document.body);
}
