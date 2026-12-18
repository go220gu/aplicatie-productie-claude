"use client";
import { DependencyBadge, DependencySettingsButton } from '@/components/OperationDependencies';
import { FeatureGate } from '@/context/AppFeaturesProvider';
import { useQuickProgress } from '@/context/QuickProgressProvider';
import CalendarProgressEditor from '@/components/CalendarProgressEditor';
import type { ComponentProps } from 'react';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, RotateCcw, TriangleAlert, X } from 'lucide-react';
import OperatorProgressControl from '@/components/OperatorProgressControl';
import { machineHasProblem, machineProgress, machineStatus, type MachineCalendarTask } from '@/lib/machineCalendar';
import type { CalendarOperationAction, CalendarOperationResult } from '@/lib/calendarOperationActions';

export type OperationAnchor={left:number;bottom:number};
function CalendarOperationEditorContent({tasks,anchor,disabled,onClose,onAction}: {
  tasks:MachineCalendarTask[];anchor:OperationAnchor;disabled:boolean;onClose:()=>void;
  onAction:(task:MachineCalendarTask,action:CalendarOperationAction)=>Promise<CalendarOperationResult>;
}) {
  const identity=(task:MachineCalendarTask)=>`${task.order.id}:${task.key}`;
  const [selected,setSelected]=useState(tasks[0]?identity(tasks[0]):'');
  const [problemForm,setProblemForm]=useState(false),[description,setDescription]=useState('');
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const saving=useRef(false),panel=useRef<HTMLDivElement>(null);
  const [viewport,setViewport]=useState(()=>({width:window.innerWidth,height:window.innerHeight}));
  useEffect(()=>{const update=()=>setViewport({width:window.innerWidth,height:window.innerHeight});window.addEventListener('resize',update);return()=>window.removeEventListener('resize',update);},[]);
  useEffect(()=>{const previous=document.activeElement as HTMLElement|null;panel.current?.focus({preventScroll:true});return()=>{if(previous?.isConnected)previous.focus({preventScroll:true});};},[]);
  useEffect(()=>{const close=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();if(!saving.current)onClose();}};window.addEventListener('keydown',close,true);return()=>window.removeEventListener('keydown',close,true);},[onClose]);
  const locked=disabled||busy;
  const perform=async(task:MachineCalendarTask,action:CalendarOperationAction)=>{
    if(!task||disabled||saving.current)return false;
    saving.current=true;setBusy(true);setError('');setNotice('');
    try{const result=await onAction(task,action);setNotice(result.warning||'Modificarea a fost salvată.');if(action.type==='problem')setProblemForm(false);return true;}
    catch(err){setError(err instanceof Error?err.message:'Modificarea nu a putut fi salvată.');return false;}
    finally{saving.current=false;setBusy(false);}
  };
  const top=Math.max(8,Math.min(anchor.bottom+6,viewport.height-440));
  return createPortal(<div className="fixed inset-0 z-[110]" onPointerDown={event=>{if(event.target===event.currentTarget&&!saving.current)onClose();}}>
    <div ref={panel} tabIndex={-1} role="dialog" aria-label="Editează starea lucrării" className="fixed flex w-80 max-w-[calc(100vw-16px)] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-800 shadow-2xl outline-none" style={{left:Math.max(8,Math.min(anchor.left,viewport.width-328)),top,maxHeight:viewport.height-top-8}} onPointerDown={event=>event.stopPropagation()} onClick={event=>event.stopPropagation()} onContextMenu={event=>event.stopPropagation()}>
      <header className="flex shrink-0 items-center justify-between gap-2 border-b bg-slate-50 px-3 py-2"><div><h3 className="text-xs font-bold">Starea lucrării</h3><p className="text-[10px] text-slate-500">Sincronizată cu modul operator</p></div><button type="button" aria-label="Închide editarea stării" disabled={busy} onClick={onClose} className="rounded p-1 hover:bg-slate-200"><X size={15}/></button></header>
      <div className="min-h-0 space-y-1 overflow-y-auto p-2">
        {tasks.map(task => {
          const hasProblem=machineHasProblem(task.plan),finished=task.plan.status==='finished';
          const run=(action:CalendarOperationAction)=>perform(task,action);
          return <section key={identity(task)} className="space-y-1 rounded-lg border p-2">
          <div><p className="text-[10px] font-bold uppercase text-indigo-600">{task.machine.nume}{task.order.ibee_id?` · #${task.order.ibee_id}`:''}</p><p className="mt-1 text-xs font-semibold leading-snug">{task.plan.source_task?.title||task.order.titlu||task.order.client}</p><p className={`mt-1 text-[10px] font-bold ${hasProblem?'text-red-600':finished?'text-blue-600':'text-slate-500'}`}>{machineStatus(hasProblem?'problem':task.plan.status).label}</p></div>
          {<div className="flex flex-wrap items-center gap-2"><DependencyBadge orderId={task.order.id} operationKey={task.key}/><DependencySettingsButton orderId={task.order.id} operationKey={task.key} disabled={locked}/></div>}
          <OperatorProgressControl compact typographyRole="calendarProgress" target={task.order.id} operationKey={task.key} progress={machineProgress(task.plan)} problem={!!hasProblem} status={task.plan.status||'idle'} disabled={locked} onCommit={value=>run({type:'progress',value})}/>
          <div className="flex gap-2"><button type="button" disabled={locked} onClick={()=>{void run({type:finished?'reopen':'finish'});}} className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-blue-600 px-1.5 py-1 text-[10px] font-semibold text-white disabled:opacity-40">{finished?<RotateCcw size={13}/>:<Check size={13}/>} {finished?'Redeschide':'Gata'}</button><button type="button" disabled={locked} aria-pressed={!!hasProblem} onClick={()=>{if(hasProblem)void run({type:'resolveProblem'});else{setSelected(identity(task));setProblemForm(value=>selected===identity(task)?!value:true);setDescription('');}}} className={`inline-flex flex-1 items-center justify-center gap-1 rounded-lg border px-1.5 py-1 text-[10px] font-semibold disabled:opacity-40 ${hasProblem?'border-red-600 bg-red-600 text-white':'border-red-200 bg-red-50 text-red-700'}`}><TriangleAlert size={13}/>{hasProblem?'Rezolvă':'Problemă'}</button></div>
          {finished&&<p className="text-[10px] text-slate-500">Redeschiderea setează progresul la 90%, ca în modul operator.</p>}
          {hasProblem&&task.plan.problem_desc&&<p className="rounded border border-red-100 bg-red-50 p-2 text-[11px] whitespace-pre-wrap text-red-800">{task.plan.problem_desc}</p>}
          {problemForm&&selected===identity(task)&&<form onSubmit={event=>{event.preventDefault();void run({type:'problem',description});}}><label className="text-xs font-semibold">Descrie problema<textarea aria-label="Descrierea problemei" autoFocus required disabled={locked} rows={3} value={description} onChange={event=>setDescription(event.target.value)} className="mt-1 w-full rounded-md border border-red-200 p-2 text-xs"/></label><div className="mt-2 flex justify-end gap-2"><button type="button" disabled={locked} onClick={()=>setProblemForm(false)} className="text-xs text-slate-500">Anulează</button><button disabled={locked||!description.trim()} className="rounded bg-red-600 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-40">Semnalează problema</button></div></form>}
          {!!task.plan.pending_problem_alert&&<button type="button" disabled={locked} onClick={()=>{void run({type:'retryProblem'});}} className="text-xs font-semibold text-red-700 underline">Retrimite alerta despre problemă</button>}
          </section>;
        })}
        {error&&<p role="alert" className="text-xs text-red-700">{error}</p>}{notice&&<p role="status" className="text-xs text-slate-600">{notice}</p>}
      </div>
    </div>
  </div>,document.body);
}

export default function CalendarOperationEditor(props: ComponentProps<typeof CalendarOperationEditorContent> & { target?: string }) {
  const { allowed } = useQuickProgress();
  return <FeatureGate id="calendarOperationEditing">{props.target && allowed
    ? <CalendarProgressEditor target={props.target} onClose={props.onClose} readOnly={props.disabled} operations={props.tasks} onOperationAction={props.onAction}/>
    : <CalendarOperationEditorContent {...props} />}</FeatureGate>;
}
