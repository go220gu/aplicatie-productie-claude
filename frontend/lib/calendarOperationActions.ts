import pb from '@/lib/pocketbase';
import { machineHasProblem, type MachineCalendarTask, type MachinePlan } from '@/lib/machineCalendar';
import { standaloneMetadata, standalonePlanPayload, type StandaloneTaskRecord } from '@/lib/machineStandaloneTasks';
import { reportOperatorProblem, resolvedProblemChange } from '@/lib/machineOperatorActions';
import type { AlertActor } from '@/lib/machineAlerts';

export type CalendarOperationAction =
  | { type:'finish' }
  | { type:'reopen' }
  | { type:'progress'; value:number }
  | { type:'problem'; description:string }
  | { type:'resolveProblem' }
  | { type:'retryProblem' };
export type CalendarOperationResult = { changed:boolean; warning?:string };

/** Write only the selected operation, using the same fields as operator mode. */
export async function editCalendarOperation(task:MachineCalendarTask,action:CalendarOperationAction,actor:AlertActor,canEdit:boolean):Promise<CalendarOperationResult> {
  if(!canEdit||!actor.id||pb.authStore.record?.id!==actor.id)throw new Error('Nu ai drept de modificare sau sesiunea a expirat.');
  const standaloneId=task.order._standaloneTaskId;
  const collection=standaloneId?'calendar_entries':'comenzi',id=standaloneId||task.order.id;
  const fresh=await pb.collection(collection).getOne(id,{requestKey:null});
  const old:MachinePlan|undefined=standaloneId?standaloneMetadata(fresh as unknown as StandaloneTaskRecord).plan:fresh.planificare_resurse?.[task.key];
  if(!old||standaloneId&&fresh.group_id!==`machine-task:${task.machine.id}`)throw new Error('Lucrarea nu mai există pe acest departament. Reîncarcă planificarea.');
  if(!standaloneId&&(fresh.status==='livrat'||fresh.status==='anulata'))throw new Error('Comanda este deja livrată sau anulată.');
  if(action.type==='problem'||action.type==='retryProblem') {
    const description=action.type==='problem'?action.description:old.problem_desc||'';
    if(action.type==='retryProblem'&&!old.pending_problem_alert)return {changed:false};
    try{await reportOperatorProblem(task.order,task.key,task.machine,actor,description);return {changed:true};}
    catch(error){if(error instanceof Error&&error.message.startsWith('Problema a fost salvată'))return {changed:true,warning:error.message};throw error;}
  }
  let change:MachinePlan,log:string;
  switch(action.type) {
    case 'finish':
      if(old.status==='finished')return {changed:false};
      change={status:'finished',progress:100,completed_at:new Date().toISOString()};log='Finalizat';break;
    case 'reopen':
      if(old.status!=='finished')throw new Error('Lucrarea nu mai este terminată. Verifică starea actualizată.');
      change={status:'paused',progress:90};log='Redeschis';break;
    case 'progress':
      if(old.status==='finished')throw new Error('Redeschide lucrarea înainte de a modifica progresul.');
      if(!Number.isFinite(action.value)||action.value<0||action.value>100)throw new Error('Progresul trebuie să fie între 0 și 100%.');
      if(old.progress===Math.round(action.value))return {changed:false};
      change={progress:Math.round(action.value)};log=`Progres: ${change.progress}%`;break;
    case 'resolveProblem':
      if(!machineHasProblem(old)&&!old.pending_problem_alert)return {changed:false};
      change=resolvedProblemChange(old);log='Problema a fost rezolvată';break;
    default: throw new Error('Acțiunea aleasă nu este disponibilă.');
  }
  const next={...old,...change};
  if(action.type==='reopen')delete next.completed_at;
  // A problem toggle on an already finished operation must not change its rank.
  if(old.status==='finished'&&next.status==='finished'&&old.completed_at)next.completed_at=old.completed_at;
  if(standaloneId) {
    const record=fresh as unknown as StandaloneTaskRecord,payload=standalonePlanPayload(record,change);
    const metadata=JSON.parse(payload.notes);metadata.plan=next;
    await pb.collection(collection).update(id,{...payload,notes:JSON.stringify(metadata)},{requestKey:null});
  } else {
    await pb.collection(collection).update(id,{planificare_resurse:{...fresh.planificare_resurse,[task.key]:next}},{requestKey:null});
  }
  const warnings:string[]=[];
  if(!standaloneId&&action.type==='finish') {
    try {await pb.collection('operator_completari').create({utilaj:task.machine.nume,comanda_id:task.order.id,machine_key:task.key,data_finalizare:next.completed_at,titlu:fresh.titlu||'',client:fresh.client||'',ibee_id:fresh.ibee_id||''},{requestKey:null});}
    catch {warnings.push('Starea a fost salvată, dar înregistrarea în istoricul completărilor nu a putut fi confirmată.');}
  }
  if(!standaloneId) {
    try{await pb.collection('comentarii').create({comanda_id:task.order.id,user_id:actor.id,text:`[${task.key}] Din calendar: ${log}`},{requestKey:null});}
    catch{warnings.push('Starea a fost salvată, dar comentariul de audit nu a putut fi înregistrat.');}
  }
  return {changed:true,...(warnings.length?{warning:warnings.join(' ')}:{})};
}
