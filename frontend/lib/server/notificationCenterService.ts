import {notificationOrderId,notificationRequestId} from '../notificationInbox';
import { NOTICE_SLUGS } from '../notificationEvents';
import { traducereFirma } from './traducere';
import type PocketBase from 'pocketbase';
import type {RecordModel} from 'pocketbase';
export type PushSubscriptionData = {endpoint:string;keys:{p256dh:string;auth:string}};
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { CENTER_EVENTS, bucharestClock, dupaLiniste, bucharestMidnight, centerMatches, centerTemplate, safeNotificationLink, validPushEndpoint, validateCenterSettings, newCenterRule, type CenterRule, type CenterSettings } from '../notificationCenter';
import { completeaza } from '../notificationDefaults';
import { listeZi } from './listeZi';
import { quickProgressAccess } from './quickProgressAccess';
import { WorkflowIssueError } from './workflowIssuesService';
type Actor = { id: string; client: PocketBase };
type Values = Record<string, unknown>;
type Message = { title: string; text: string; link: string; sound: boolean; messageId: string; device?: string; channel: 'inapp' | 'push' | 'email'; rule: string; event: string; actor: string; ruleId: string; test: boolean; quietId?: string; quietScope?: string };
type QuietEvent = { quiet: true; scope: string; ruleId: string; orderId: string; actorId: string; slug: string; payload: Values; preview?: Values; mentioned?: string[]; firesc?: string[]; link?: string; cerere?: string };
/** Scris de server în aceeași tranzacție cu operația: ce s-a întâmplat și pe cine privește. */
export type NoticeData = { notice: true; event: string; mesaj: string; link: string; firesc: string[]; comanda?: string; cerere?: string };
export const centerId = (...parts: unknown[]) => createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0,15);
const status = (e: unknown) => Number((e as {status?:number})?.status);
const noRow = async (p: Promise<RecordModel>) => { try { return await p; } catch(e) { if(status(e)===404)return null;throw e; } };
const id = (value: unknown) => typeof value === 'string' && /^[a-z0-9]{15}$/.test(value);
const configId = centerId('notification-center-config');
const ids = (value: unknown): string[] => Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : typeof value === 'string' ? [value] : [];
export class NotificationCenterService {
  private deadline = Date.now() + 23000;
  constructor(private admin: PocketBase, private transport: (subscription: PushSubscriptionData, payload: unknown) => Promise<void>, private secret: string, private now = () => new Date()) {}
  // Snapshot belongs to one HTTP request, never shared across actors/instances.
  private configuration?: { revision: number; settings: CenterSettings };
  useConfiguration(value: { revision: number; settings: CenterSettings }) { this.configuration = value; }
  async settings() { if (this.configuration) return this.configuration; const row = await noRow(this.admin.collection('notification_center_config').getOne(configId,{requestKey:null})); return { revision:Number(row?.revision||0), settings: completeaza(row?.data as CenterSettings | undefined) }; }
  async manage(actor: {id:string}) { if (!(await quickProgressAccess(this.admin,actor.id)).canManage) throw new WorkflowIssueError('Ai nevoie de drept de administrare.',403); }
  async panel(actor: Actor) {
    await this.manage(actor); const config=await this.settings();
    const [users,statuses,log,devices] = await Promise.all([this.admin.collection('users').getFullList({fields:'id,name,nume_complet,roluri',requestKey:null}),this.admin.collection('workflow_statuses').getFullList({fields:'slug,nume',requestKey:null}),this.admin.collection('notification_outbox').getList(1,40,{filter:'kind="job" || (kind="cursor" && data.quiet=true && (state="pending" || state="sending" || state="failed"))',sort:'-created',requestKey:null}),this.admin.collection('notification_devices').getFullList({fields:'id,user_id,active,updated,data.label',requestKey:null})]);
    return {...config,users:users.map(u=>({id:u.id,name:String(u.nume_complet||u.name||u.id)})),statuses,priorities:await this.admin.collection('workflow_priorities').getFullList({fields:'slug,nume',requestKey:null}).catch(()=>[]),mail:(await this.admin.send<{email?:boolean}>('/api/craftelis/cont/stare',{method:'GET',requestKey:null}).catch(()=>null))?.email===true,departments:(await this.admin.collection('global_tags').getFullList({filter:'tip="utilaj"',sort:'nume',fields:'id,nume',requestKey:null}).catch(()=>[])).map(t=>({id:t.id,name:String(t.nume)})),log:log.items.map(row=>({id:row.id,userId:row.user_id,state:row.state,attempts:row.attempts,created:row.created,due:row.due,channel:row.data?.quiet?'delay':row.data?.channel,title:row.data?.quiet?centerTemplate(config.settings.rules.find(rule=>rule.id===row.data.ruleId)?.title||'Notificare amânată',row.data.preview||row.data.payload||{}):row.data?.title,error:row.data?.error,displayed:row.displayed_at,opened:row.opened_at})),devices:devices.map(d=>({id:d.id,userId:d.user_id,active:d.active,label:d.data?.label,updated:d.updated}))};
  }
  async save(actor: Actor,input: Values) {
    await this.manage(actor);const before=await this.settings();if(input.revision!==before.revision)throw new WorkflowIssueError('Configurația a fost modificată de alt coleg. Reîncarcă înainte de salvare.',409);
    let settings: CenterSettings;try {settings=validateCenterSettings(input.settings);}catch(e){throw new WorkflowIssueError((e as Error).message);}
    const users=await this.admin.collection('users').getFullList({fields:'id',requestKey:null});const existing=new Set(users.map((u:RecordModel)=>u.id));
    // Un cont șters nu blochează salvarea celorlalte reguli; o regulă rămasă fără destinatari se oprește.
    settings.rules=settings.rules.map(rule=>{const kept=rule.users.filter(uid=>existing.has(uid));if(kept.length===rule.users.length)return rule;const empty=!kept.length&&!rule.recipients.length&&!rule.roles?.length&&!rule.departments?.length;return{...rule,users:kept,...(empty?{enabled:false,recipients:['admins']}:{})};});
    settings.activatedAt = before.settings.activatedAt || (settings.enabled ? this.now().toISOString() : '');
    const batch=this.admin.createBatch();batch.collection('notification_center_config').create({id:centerId('config-guard',before.revision),revision:before.revision,data:{actor:actor.id}});batch.collection('notification_center_config').upsert({id:configId,revision:before.revision+1,data:settings});
    try {await batch.send();}catch(e){if((await this.settings()).revision!==before.revision)throw new WorkflowIssueError('Configurația a fost schimbată între timp.',409);throw e;}
    return {revision:before.revision+1,settings};
  }
  async importLegacy(actor:Actor){
    await this.manage(actor);const rules:CenterRule[]=[],warnings:string[]=[];
    const old=await this.admin.collection('notification_rules').getFullList({requestKey:null}).catch(e=>{if(status(e)===404)return[];throw e;}),statusRules=await this.admin.collection('status_notification_rules').getFullList({requestKey:null}).catch(e=>{if(status(e)===404)return[];throw e;}),users=await this.admin.collection('users').getFullList({fields:'id',requestKey:null});
    const groups:Record<string,string[]>={agent:['agent'],operators:['operators'],agent_si_operators:['agent','operators'],admins:['admins'],persoane_comanda:['agent','team'],persoane_comanda_cu_aprovizionare:['agent','team','supplies'],toti_userii:['all']};
    const legacyRows:(RecordModel & {legacyType:string})[]=[...old.map(r=>({...r,legacyType:'event'})),...statusRules.map(r=>({...r,legacyType:'status'}))];
    for(const row of legacyRows){
      try{
        let config:Record<string,unknown>=row.recipients_config||{};if(typeof config==='string')config=JSON.parse(config);
        const recipients=new Set<string>();for(const[key,mapped]of Object.entries({agent:'agent',operators:'operators',aprovizionare:'supplies',admins:'admins',toti_userii:'all',toti_din_comanda:'team'}))if(config[key])recipients.add(mapped);
        if(!recipients.size)for(const group of groups[row.recipients||'agent']||['agent'])recipients.add(group);
        if(config.toti_din_comanda)recipients.add('agent');
        const rule={...newCenterRule(),id:centerId('legacy-rule',row.legacyType,row.id),enabled:false,includeActor:true,name:String(row.label||row.slug||'Regulă importată').slice(0,120),event:row.legacyType==='status'?'comanda_status':row.slug,title:'Comanda {numar}',text:String(row.template||'{client} · {titlu}: {status}').slice(0,1000),recipients:row.legacyType==='status'?[]:[...recipients],users:ids(row.legacyType==='status'?row.user_ids:config.custom_users).filter(uid=>users.some(u=>u.id===uid)),match:row.legacyType==='status'?'any':'all',conditions:row.legacyType==='status'?ids(row.status_slugs).map(value=>({field:'status',op:'eq',value})):[]} as CenterRule;
        validateCenterSettings({enabled:false,activatedAt:'',rules:[rule]});rules.push(rule);
      }catch(e){warnings.push(`${row.label||row.slug||'Regulă'}: ${(e as Error).message}`);}
    }return{rules,warnings};
  }
  async register(actor: Actor,input: Values) {
    const sub=input.subscription as {endpoint?:string;keys?:{p256dh?:string;auth?:string}};
    if(!sub||typeof sub.endpoint!=='string'||sub.endpoint.length>4096||!validPushEndpoint(sub.endpoint)||!sub.keys||!/^[-_a-zA-Z0-9]{80,100}$/.test(sub.keys.p256dh||'')||!/^[-_a-zA-Z0-9]{20,30}$/.test(sub.keys.auth||''))throw new WorkflowIssueError('Abonament push invalid.');
    const deviceId=centerId('device',sub.endpoint), old=await noRow(this.admin.collection('notification_devices').getOne(deviceId,{requestKey:null}));
    // The endpoint belongs to this browser installation, not a user supplied ID.
    const record={id:deviceId,user_id:actor.id,endpoint_hash:createHash('sha256').update(sub.endpoint).digest('hex'),active:true,data:{subscription:sub,label:String(input.label||'Browser').slice(0,100)}};
    if(old)await this.admin.collection('notification_devices').update(deviceId,record,{requestKey:null});else await this.admin.collection('notification_devices').create(record,{requestKey:null});return {ok:true,id:deviceId};
  }
  async unregister(actor:Actor,input:Values) { if(!id(input.id))throw new WorkflowIssueError('Dispozitiv invalid.');const d=await this.admin.collection('notification_devices').getOne(String(input.id),{requestKey:null});if(d.user_id!==actor.id)throw new WorkflowIssueError('Dispozitivul nu aparține contului.',403);await this.admin.collection('notification_devices').update(d.id,{active:false},{requestKey:null});return{ok:true}; }
  private names: Promise<Map<string,string>> | undefined;
  private async context_names() { this.names ||= Promise.all(['workflow_statuses','workflow_priorities'].map(c=>this.admin.collection(c).getFullList({fields:'slug,nume',requestKey:null}).catch(()=>[]))).then(([a,b])=>new Map([...a.map(x=>['s:'+x.slug,String(x.nume||x.slug)] as [string,string]),...b.map(x=>['p:'+x.slug,String(x.nume||x.slug)] as [string,string])])); return this.names; }
  async context(order: RecordModel,payload:Values={},actorId='',cerereId=''): Promise<Values> {
    const names=await this.context_names(),cid=cerereId||String(order.cerere_ref||''),cerere=id(cid)?await noRow(this.admin.collection('cereri').getOne(cid,{fields:'id,numar,stare,titlu,client',requestKey:null})):null;
    const plans=Object.values(order.planificare_resurse||{}) as {progress?:unknown;problem_active?:boolean;status?:string}[], clock=bucharestClock(this.now()),rawDay=String(order.termen_limita||''),day=/^\d{4}-\d{2}-\d{2}$/.test(rawDay)?rawDay:Number.isFinite(Date.parse(rawDay))?bucharestClock(new Date(rawDay)).date:'';
    return {...Object.fromEntries(Object.entries(payload).filter(([key,value])=>['mesaj','operatiune','operator','utilaj','data_veche','data_noua','tag','actiune'].includes(key)&&typeof value==='string').map(([key,value])=>[key,String(value).slice(0,1500)])),numar:cerereId&&cerere?.numar||order.ibee_id||order.numar||'',titlu:order.titlu||cerere?.titlu||'',client:order.client||cerere?.client||'',stare_cerere:cerere?.stare||null,status_nume:names.get('s:'+order.status)||order.status||'',prioritate_nume:names.get('p:'+order.prioritate)||order.prioritate||'',status:order.status||'',prioritate:order.prioritate||'',termen:day,deadline_days:/^\d{4}-\d{2}-\d{2}$/.test(day)?Math.round((Date.parse(day)-Date.parse(clock.date))/86400000):null,aprovizionare:order.status_flux?.aprovizionare||'',progres:plans.length?Math.max(...plans.map(p=>Number(p.progress)||0)):0,problema:plans.some(p=>p.problem_active||p.status==='problem')?'da':'nu',utilaj:payload.utilaj||Object.keys(order.planificare_resurse||{}).join(', '),nume_utilizator:actorId?await this.admin.collection('users').getOne(actorId,{fields:'name,nume_complet',requestKey:null}).then(u=>u.nume_complet||u.name||actorId):'Sistem'};
  }
  private recipientCatalog: Promise<[RecordModel[],RecordModel[],RecordModel[],RecordModel[],RecordModel[]]> | undefined;
  async recipients(rule: CenterRule,order:RecordModel,actorId:string) {
    this.recipientCatalog ||= Promise.all([this.admin.collection('users').getFullList({fields:'id,roluri,username,assigned_machines,dezactivat',requestKey:null}).then(l=>l.filter(u=>!u.dezactivat)),this.admin.collection('role_permissions').getFullList({fields:'role_id,role_name,permissions',requestKey:null}),this.admin.collection('global_tags').getFullList({fields:'id,nume,linked_operators,user_associated',requestKey:null}),this.admin.collection('agenti_vanzari').getFullList({fields:'id,user_account',requestKey:null}),this.admin.collection('delegari').getFullList({filter:this.admin.filter('revocata=false && de_la<={:a} && pana_la>={:a}',{a:this.now().toISOString().replace('T',' ')}),fields:'delegat,rol',requestKey:null}).catch(()=>[])]);
    const [users,roles,tags,agents,delegations] = await this.recipientCatalog;
    const targets=new Set(rule.users),has=(s:string)=>rule.recipients.includes(s);
    const tagMatches=(t:RecordModel,values:string[])=>values.includes(t.id)||values.includes(t.nume);
    if(has('firesc'))ids(order.__firesc).forEach(uid=>targets.add(uid));
    if(rule.roles?.length){const chosen=new Set(rule.roles);for(const u of users)if(ids(u.roluri).some(role=>chosen.has(role))||delegations.some(d=>d.delegat===u.id&&chosen.has(d.rol)))targets.add(u.id);}
    if(has('mentioned'))ids(order.__notificationMentioned).forEach(uid=>targets.add(uid));
    if(has('agent')){const a=agents.find((a:RecordModel)=>a.id===order.agent_vanzari_ref);ids(a?.user_account).forEach(uid=>targets.add(uid));}
    const resolveTag = (t:RecordModel,seen=new Set<string>()) => { if(seen.has(t.id))return;seen.add(t.id);ids(t.user_associated).forEach(uid=>targets.add(uid));for(const linked of ids(t.linked_operators)){const person=tags.find((p:RecordModel)=>p.id===linked);if(person)resolveTag(person,seen);else if(users.some((u:RecordModel)=>u.id===linked))targets.add(linked);} };
    if(rule.departments?.length){const chosen=tags.filter((t:RecordModel)=>rule.departments!.includes(t.id));chosen.forEach((t:RecordModel)=>resolveTag(t));users.filter((u:RecordModel)=>ids(u.assigned_machines).some(mid=>chosen.some((m:RecordModel)=>m.id===mid))).forEach((u:RecordModel)=>targets.add(u.id));}
    if(has('team'))tags.filter((t:RecordModel)=>tagMatches(t,ids(order.tags_persoane))).forEach((t:RecordModel)=>resolveTag(t));
    if(has('operators')) { const names=[...ids(order.tags_utilaje),...Object.keys(order.planificare_resurse||{}).map(k=>k.split('__')[0])];const machines=tags.filter((t:RecordModel)=>tagMatches(t,names));machines.forEach((t:RecordModel)=>resolveTag(t));users.filter((u:RecordModel)=>ids(u.assigned_machines).some(mid=>machines.some((m:RecordModel)=>m.id===mid))).forEach((u:RecordModel)=>targets.add(u.id)); }
    for(const user of users){const memberships=ids(user.roluri), linked=roles.filter((r:RecordModel)=>memberships.includes(r.role_id)||memberships.includes(r.role_name)),names=[...memberships,...linked.map((r:RecordModel)=>r.role_name)].map(s=>String(s).toLowerCase());if(has('all')||has('admins')&&(user.username==='admin'||names.some(s=>['admin','administrator'].includes(s)))||has('supplies')&&(names.includes('aprovizionare')||linked.some((r:RecordModel)=>r.permissions?.aprovizionare==='edit')))targets.add(user.id);}
    if(has('self')&&actorId)targets.add(actorId);if(!rule.includeActor&&!has('self'))targets.delete(actorId);
    return [...targets].filter(uid=>users.some((u:RecordModel)=>u.id===uid));
  }
  async createOnce(collection:string,record:Record<string,unknown> & {id:string}) {try{return await this.admin.collection(collection).create(record,{requestKey:null});}catch(e){const previous=await noRow(this.admin.collection(collection).getOne(record.id,{requestKey:null}));if(previous){if(['kind','user_id'].some(key=>record[key]&&previous[key]!==record[key]))throw new WorkflowIssueError('Conflict de identificare pentru notificare.',409);return previous;}throw e;}}
  async enqueue(userId:string,rule:CenterRule,values:Values,eventId:string,link:string,actorId='',existingMessage='',test=false,quiet?:{quietId:string;quietScope:string}) {
    if(Date.now()>this.deadline)throw new WorkflowIssueError('Continuarea trimiterilor este păstrată pentru următoarea verificare.',503);
    const messageId=existingMessage||centerId('message',eventId,rule.id,userId), common={title:centerTemplate(rule.title,values).slice(0,120),text:centerTemplate(rule.text,values).slice(0,1500),link:safeNotificationLink(link),sound:rule.sound,push:rule.push,messageId,rule:rule.name,event:rule.event,actor:actorId,ruleId:rule.id,test,...quiet};
    const origin=await this.createOnce('notification_outbox',{id:centerId('origin',messageId),kind:'origin',user_id:userId,data:common});if(origin.state==='sent')return messageId;
    if(!existingMessage)await this.createOnce('notification_outbox',{id:centerId('inapp',messageId),kind:'job',user_id:userId,state:'pending',attempts:0,due:this.now().toISOString(),data:{...common,channel:'inapp'}});
    if(rule.push){const devices=await this.admin.collection('notification_devices').getFullList({filter:`user_id="${userId}" && active=true`,fields:'id',requestKey:null});for(const device of devices)await this.createOnce('notification_outbox',{id:centerId('push',messageId,device.id),kind:'job',user_id:userId,state:'pending',attempts:0,due:(rule.urgent||test?this.now():dupaLiniste(this.now(),(await this.settings()).settings.quiet)).toISOString(),data:{...common,channel:'push',device:device.id}});}
    if(rule.email)await this.createOnce('notification_outbox',{id:centerId('email',messageId),kind:'job',user_id:userId,state:'pending',attempts:0,due:this.now().toISOString(),data:{...common,channel:'email'}});
    await this.admin.collection('notification_outbox').update(origin.id,{state:'sent'},{requestKey:null});
    return messageId;
  }
  async event(actor:Actor,input:Values) {
    const settings=(await this.settings()).settings;if(!settings.enabled)return{enabled:false,handled:false};
    const slug=String(input.event),orderId=String(input.orderId||'');if(!Object.hasOwn(CENTER_EVENTS,slug)||(['programat','rezumat','sistem_existent'].includes(slug)||Object.hasOwn(NOTICE_SLUGS,slug))||!id(orderId)||!id(input.eventId))throw new WorkflowIssueError('Eveniment invalid.');
    // Authenticate the HTTP caller and validate the event above, but do not load
    // order data, resolve roles or create an empty outbox frame for disabled events.
    if (!settings.rules.some(rule => rule.enabled && rule.event === slug)) return { handled: true, queued: 0, ignored: true };
    const order=await actor.client.collection('comenzi').getOne(orderId,{requestKey:null}).catch(e=>{if(status(e)===404)throw new WorkflowIssueError('Comanda nu mai există sau nu ai acces la ea.',404);throw e;});
    const access=await quickProgressAccess(this.admin,actor.id),user=await this.admin.collection('users').getOne(actor.id,{fields:'roluri',requestKey:null}),roles=await this.admin.collection('role_permissions').getFullList({requestKey:null});
    if(!access.canManage&&!roles.some(r=>(ids(user.roluri).includes(r.role_id)||ids(user.roluri).includes(r.role_name))&&['fise_comanda','lista_comenzi','meniu_contextual','calendar','mod_operator','aprovizionare'].some(key=>r.permissions?.[key]==='edit')))throw new WorkflowIssueError('Nu ai drept de modificare pentru acest eveniment.',403);
    if(['comanda_mention','chat_mesaj','chat_mesaj_rapid','comanda_tag_modificat'].includes(slug))order.__notificationMentioned=ids(input.mentioned).filter(id).slice(0,50);
    const frameId=centerId('event',actor.id,input.eventId),existing=await noRow(this.admin.collection('notification_outbox').getOne(frameId,{requestKey:null}));
    type Frame={orderId:string;slug:string;values:Values;payload?:Values;mentioned?:string[];tasks:{rule:CenterRule;users:string[]}[]};
    let frame:Frame;
    if(existing){frame=existing.data as Frame;if(frame.orderId!==orderId||frame.slug!==slug)throw new WorkflowIssueError('Identificatorul a fost folosit pentru alt eveniment.');}
    else{
      const payload=Object.fromEntries(Object.entries((input.payload||{}) as Values).filter(([key,value])=>['mesaj','operatiune','operator','utilaj','data_veche','data_noua','tag','actiune'].includes(key)&&typeof value==='string').map(([key,value])=>[key,String(value).slice(0,1500)]));
      const values=await this.context(order,payload,actor.id),tasks=await this.tasks(settings,slug,values,order,actor.id);
      frame={orderId,slug,values,payload,mentioned:ids(order.__notificationMentioned),tasks};
      if(Buffer.byteLength(JSON.stringify(frame),'utf8')>60000)throw new WorkflowIssueError('Regulile acestui eveniment au prea mulți destinatari sau texte prea mari. Simplifică regulile.');
      frame=(await this.createOnce('notification_outbox',{id:frameId,kind:'cursor',user_id:actor.id,data:frame})).data as Frame;
    }
    let count=0;
    for(const task of frame.tasks){
      if(task.rule.delayMinutes){
        const scope=centerId('quiet-scope',task.rule.id,orderId,slug);
        await this.createOnce('notification_outbox',{id:centerId('quiet-event',frameId,task.rule.id),kind:'cursor',state:'pending',attempts:0,user_id:actor.id,due:new Date(this.now().getTime()+task.rule.delayMinutes*60000).toISOString(),data:{quiet:true,scope,ruleId:task.rule.id,orderId,actorId:actor.id,slug,payload:frame.payload||{},preview:frame.values,mentioned:frame.mentioned||[]} satisfies QuietEvent});
      }else for(const uid of new Set(task.users)){if(Date.now()>this.deadline)throw new WorkflowIssueError('Continuarea notificărilor a fost păstrată pentru reîncercare.',503);await this.enqueue(uid,task.rule,frame.values,frameId,`/comenzi/${order.id}`,actor.id);count++;}
    }
    return{enabled:true,handled:true,recipients:count};
  }
  /** Un coleg primește un singur mesaj pentru același eveniment: întâi regulile firmei, apoi cele cu condiții, apoi cele generale. */
  private async tasks(settings:CenterSettings,slug:string,values:Values,order:RecordModel,actorId:string) {
    const rang=(r:CenterRule)=>(r.id.startsWith('std')?2:0)+(r.conditions.length?0:1),sent=new Set<string>(),out:{rule:CenterRule;users:string[]}[]=[];
    for(const rule of settings.rules.filter(r=>r.enabled&&r.event===slug&&(!!r.delayMinutes||centerMatches(r,values))).sort((a,b)=>rang(a)-rang(b))){
      const users=rule.delayMinutes?[]:(await this.recipients(rule,order,actorId)).filter(uid=>!sent.has(uid));users.forEach(uid=>sent.add(uid));out.push({rule,users});
    }return out;
  }
  /** Anunțurile serverului (cereri, BT-uri, termene, livrări), scrise odată cu operația. */
  async notices() {
    const settings=(await this.settings()).settings,rows=await this.admin.collection('notification_outbox').getList(1,30,{filter:`kind="cursor" && data.notice=true && (state="pending" || state="sending") && due<="${this.now().toISOString().replace('T',' ')}"`,sort:'due,id',skipTotal:true,requestKey:null});let done=0;
    for(const row of rows.items){
      if(Date.now()>this.deadline)break;
      const data=row.data as NoticeData,attempts=Number(row.attempts||0),claim=centerId('notice-claim',row.id,attempts),batch=this.admin.createBatch();
      batch.collection('notification_outbox').create({id:claim,kind:'claim',data:{notice:row.id}});batch.collection('notification_outbox').update(row.id,{state:'sending',attempts:attempts+1,due:new Date(this.now().getTime()+60000).toISOString()});
      try{await batch.send();}catch(error){if(await noRow(this.admin.collection('notification_outbox').getOne(claim,{requestKey:null})))continue;throw error;}
      let state='sent',error='';
      try{
        if(!settings.enabled)state='skipped';
        else{
          const order=await this.noticeOrder(data);order.__firesc=data.firesc;
          const values=await this.context(order,{mesaj:data.mesaj},row.user_id,data.cerere);
          for(const task of await this.tasks(settings,data.event,values,order,row.user_id)){
            if(task.rule.delayMinutes&&order.id)await this.createOnce('notification_outbox',{id:centerId('quiet-event',row.id,task.rule.id),kind:'cursor',state:'pending',attempts:0,user_id:row.user_id,due:new Date(this.now().getTime()+task.rule.delayMinutes*60000).toISOString(),data:{quiet:true,scope:centerId('quiet-scope',task.rule.id,order.id,data.event),ruleId:task.rule.id,orderId:order.id,actorId:row.user_id,slug:data.event,payload:{mesaj:data.mesaj},preview:values,firesc:data.firesc,link:data.link,cerere:data.cerere||''} satisfies QuietEvent});
            else for(const uid of task.users)await this.enqueue(uid,task.rule,values,row.id,data.link,row.user_id);
          }
        }
      }catch{state=attempts>=7?'failed':'pending';error='Pregătirea notificării nu a reușit; se reîncearcă.';}
      await this.admin.collection('notification_outbox').update(row.id,{state,...(state==='pending'?{due:new Date(this.now().getTime()+Math.min(3600000,30000*2**attempts)).toISOString()}:{}),...(error?{data:{...data,error}}:{})},{requestKey:null});done++;
    }return{anunturi:done};
  }
  private async noticeOrder(data:NoticeData):Promise<RecordModel> {
    if(id(data.comanda))return await noRow(this.admin.collection('comenzi').getOne(data.comanda!,{requestKey:null}))||{} as RecordModel;
    if(id(data.cerere))return (await this.admin.collection('comenzi').getList(1,1,{filter:this.admin.filter('cerere_ref={:c}',{c:data.cerere}),requestKey:null})).items[0]||{} as RecordModel;
    return {} as RecordModel;
  }
  /** Rezumatele listelor de pe Acasă: fiecare coleg primește numai ce are el de făcut, iar cine nu are nimic nu primește nimic. */
  async summaries() {
    const settings=(await this.settings()).settings,clock=bucharestClock(this.now()),minute=(t:string)=>Number(t.slice(0,2))*60+Number(t.slice(3)),since=minute(clock.time);let sent=0;
    let liste:Awaited<ReturnType<typeof listeZi>>|undefined;
    for(const rule of settings.enabled?settings.rules.filter(r=>r.enabled&&r.event==='rezumat'&&r.weekdays.includes(clock.weekday)&&since>=minute(r.time)&&since-minute(r.time)<=120):[]){
      const cursorId=centerId('summary',rule.id,clock.date,rule.time);if(await noRow(this.admin.collection('notification_outbox').getOne(cursorId,{requestKey:null})))continue;
      liste||=await listeZi(this.admin,clock.date);
      for(const uid of await this.recipients({...rule,includeActor:true},{} as RecordModel,'')){
        const ale=liste(uid).filter(s=>rule.lists?.includes(s.id)&&s.randuri.length);if(!ale.length)continue;
        const total=ale.reduce((n,s)=>n+s.randuri.length,0),nume=(r:{titlu:string;nota?:string})=>r.nota?`${r.titlu} (${r.nota})`:r.titlu;
        const rezumat=ale.length===1?ale[0].randuri.slice(0,5).map(nume).join('; ')+(total>5?`; încă ${total-5}`:''):ale.map(s=>`${s.nume}: ${s.randuri.length}`).join(' · ');
        await this.enqueue(uid,rule,{rezumat,total},cursorId,ale.length===1?ale[0].toate:'/');sent++;
      }
      await this.put({id:cursorId,kind:'cursor',data:{summary:rule.id}});
    }return{rezumate:sent};
  }
  private async latestQuiet(scope:string) {
    const rows=await this.admin.collection('notification_outbox').getList(1,1,{filter:this.admin.filter('kind="cursor" && data.quiet=true && data.scope={:scope}',{scope}),sort:'-created,-id',fields:'id,due,state',requestKey:null});
    return rows.items[0];
  }
  /** Durable trailing-edge delay. Retries reuse their immutable event ID and never restart the timer. */
  async delayed() {
    const settings=(await this.settings()).settings;if(!settings.enabled)return{delayed:0};
    const until=Math.min(this.deadline,Date.now()+5000);
    const events=await this.admin.collection('notification_outbox').getList(1,20,{filter:`kind="cursor" && data.quiet=true && (state="pending" || state="sending") && due<="${this.now().toISOString().replace('T',' ')}"`,sort:'due,id',skipTotal:true,requestKey:null});let processed=0;
    for(const event of events.items){
      if(Date.now()>until)break;
      const data=event.data as QuietEvent,rule=settings.rules.find(rule=>rule.id===data.ruleId&&rule.enabled&&rule.event===data.slug);
      if(!rule?.delayMinutes||(await this.latestQuiet(data.scope))?.id!==event.id){await this.admin.collection('notification_outbox').update(event.id,{state:'skipped'},{requestKey:null});continue;}
      const attempts=Number(event.attempts||0),claim=centerId('quiet-claim',event.id,attempts),batch=this.admin.createBatch();
      batch.collection('notification_outbox').create({id:claim,kind:'claim',data:{quiet:event.id}});
      batch.collection('notification_outbox').update(event.id,{state:'sending',attempts:attempts+1,due:new Date(this.now().getTime()+120000).toISOString()});
      try{await batch.send();}catch(error){if(await noRow(this.admin.collection('notification_outbox').getOne(claim,{requestKey:null})))continue;throw error;}
      try{
        const order=await noRow(this.admin.collection('comenzi').getOne(data.orderId,{requestKey:null}));
        if(!order){await this.admin.collection('notification_outbox').update(event.id,{state:'skipped'},{requestKey:null});continue;}
        order.__notificationMentioned=data.mentioned||[];order.__firesc=data.firesc||[];
        const values=await this.context(order,data.payload,data.actorId,data.cerere);
        if(!centerMatches(rule,values)||(await this.latestQuiet(data.scope))?.id!==event.id){await this.admin.collection('notification_outbox').update(event.id,{state:'skipped'},{requestKey:null});continue;}
        for(const uid of await this.recipients(rule,order,data.actorId))await this.enqueue(uid,rule,values,event.id,data.link||`/comenzi/${order.id}`,data.actorId,'',false,{quietId:event.id,quietScope:data.scope});
        await this.admin.collection('notification_outbox').update(event.id,{state:'sent'},{requestKey:null});processed++;
      }catch{await this.admin.collection('notification_outbox').update(event.id,{state:attempts>=7?'failed':'pending',due:new Date(this.now().getTime()+Math.min(3600000,30000*2**attempts)).toISOString(),data:{...event.data,error:'Pregătirea notificării nu a reușit; se reîncearcă.'}},{requestKey:null});}
    }
    return{delayed:processed};
  }
  async test(actor:Actor,input:Values) {await this.manage(actor);const rule=(await this.settings()).settings.rules.find(r=>r.id===input.ruleId);if(!rule)throw new WorkflowIssueError('Salvează regula înainte de test.');const values={numar:'TEST',titlu:'Lucrare demonstrativă',client:'Client demonstrativ',status:'În producție',prioritate:'Urgentă',operatiune:'Print',utilaj:'Print',total:3,rezumat:'Lucrare A; Lucrare B; Lucrare C',tag:'Montaj',actiune:'adăugat',data_veche:'10.03',data_noua:'12.03',termen:bucharestClock(this.now()).date,nume_utilizator:'Test administrator',mesaj:'Test al sistemului de notificări'};const messageId=await this.enqueue(actor.id,{...rule,title:'Probă · '+rule.title},values,centerId('test',actor.id,input.testId),'/admin/notificari',actor.id,'',true);const devices=await this.admin.collection('notification_devices').getList(1,1,{filter:`user_id="${actor.id}" && active=true`,fields:'id',requestKey:null});return{ok:true,messageId,activeDevices:devices.totalItems,warning:!rule.push?'Proba este în clopoțel. Regula nu trimite pe telefon.':!devices.totalItems?'Proba este în clopoțel. Nu ai încă un dispozitiv conectat, deci pe telefon nu ajunge.':'Proba este în clopoțel și pleacă spre dispozitivele tale. A ajuns numai la tine.'};}
  signature(jobId:string,userId:string) {return createHmac('sha256',this.secret).update(`${jobId}:${userId}`).digest('hex');}
  async receipt(input:Values) {
    if(!id(input.id)||!id(input.userId)||!['displayed','opened'].includes(String(input.action)))throw new WorkflowIssueError('Confirmare invalidă.');
    const expected=Buffer.from(this.signature(String(input.id),String(input.userId))),actual=Buffer.from(String(input.token||''));
    if(actual.length!==expected.length||!timingSafeEqual(actual,expected))throw new WorkflowIssueError('Confirmare neautorizată.',403);
    const job=await this.admin.collection('notification_outbox').getOne(String(input.id),{requestKey:null});
    if(job.user_id!==input.userId||job.kind!=='job'||job.data?.channel!=='push')throw new WorkflowIssueError('Confirmare invalidă.');
    // PocketBase reads and saves the record inside the batch transaction.
    // Separate REST updates can overwrite a concurrent receipt on the same job.
    const field = input.action === 'opened' ? 'opened_at' : 'displayed_at';
    const patch = { [field]: this.now().toISOString() };
    const batch = this.admin.createBatch();
    batch.collection('notification_outbox').update(job.id, patch);
    try {
      await batch.send({ requestKey: null });
    } catch (error) {
      if (![403, 404].includes(status(error))) throw error;
      // Preserve direct updates on installations without the batch endpoint.
      await this.admin.collection('notification_outbox').update(job.id, patch, { requestKey: null });
    }
    if (input.action === 'opened') {
      const note = await noRow(this.admin.collection('notificari').getOne(job.data.messageId, { requestKey: null }));
      if (note && note.user_id === input.userId && !this.blocking(note.link)) {
        await this.admin.collection('notificari').update(note.id, { citit: true }, { requestKey: null });
      }
    }
    return { ok: true };
  }
  async inbox(actor:Actor,page=1,history=false) {
    const notes=await actor.client.collection('notificari').getList(page,100,{filter:`user_id="${actor.id}"${history?'':' && citit=false'}`,sort:'-created,-id',skipTotal:true,requestKey:null});
    if(!notes.items.length)return[];
    const filter=notes.items.map(n=>`id="${centerId('origin',n.id)}"`).join(' || ');
    const metadata=await this.admin.collection('notification_outbox').getFullList({filter:`kind="origin" && user_id="${actor.id}" && (${filter})`,fields:'data.messageId,data.sound,data.title,data.push',requestKey:null});
    const orderIds=[...new Set(notes.items.map(n=>notificationOrderId(n.link)).filter(Boolean))];
    const orders=orderIds.length?await actor.client.collection('comenzi').getFullList({filter:orderIds.map(id=>`id="${id}"`).join(' || '),fields:'id,ibee_id,numar,client,titlu',requestKey:null}):[];
    const cereriIds=[...new Set(notes.items.map(n=>notificationRequestId(n.link)).filter(Boolean))];
    const cereri=cereriIds.length?await actor.client.collection('cereri').getFullList({filter:cereriIds.map(id=>`id="${id}"`).join(' || '),fields:'id,numar,client,titlu',requestKey:null}).catch(()=>[]):[];
    return notes.items.map(n=>{const data=metadata.find(m=>m.data?.messageId===n.id)?.data;const title=data?.title||'Notificare';const text=String(n.text||'');const order=orders.find(o=>o.id===notificationOrderId(n.link))||cereri.find(c=>c.id===notificationRequestId(n.link));return{...n,text:data?.title&&text.startsWith(title+'\n')?text.slice(title.length+1):text,sound:data?.sound??false,title,push:data?.push||false,orderLabel:order?[order.ibee_id?`#${order.ibee_id}`:order.numar||'',order.client,order.titlu].filter(Boolean).join(' \u00b7 '):''};});
  }
  async clearInbox(actor:Actor,input:Values) {
    // Establish the cutoff before any write, even if a later response is lost.
    if(input.prepare===true)return{ok:true,ids:[] as string[],skipped:0,cutoff:this.now().toISOString(),nextCursor:''};
    const step=async<T>(label:string,run:()=>Promise<T>):Promise<T>=>{
      try{return await run();}catch(error){
        if(error instanceof WorkflowIssueError)throw error;
        const code=status(error);
        const response=(error as {response?:{data?:Record<string,unknown>}})?.response;
        const fields=Object.keys(response?.data||{}).filter(key=>/^[a-zA-Z_][a-zA-Z0-9_]{0,49}$/.test(key)).slice(0,8);
        console.error('Notification clear failed',{step:label,status:code||0,fields});
        throw Object.assign(new WorkflowIssueError(`Curățarea s-a oprit la „${label}” (${code?`PocketBase ${code}`:'conexiune întreruptă'}).${fields.length?` Câmpuri semnalate: ${fields.join(', ')}.`:''}`,503),{retryable:!code||[408,429,500,502,503,504].includes(code)});
      }
    };
    const orderId=String(input.orderId||'');if(orderId&&!id(orderId))throw new WorkflowIssueError('Comandă invalidă.');
    const all=input.all===true||!!orderId,selected=Array.isArray(input.ids)?[...new Set(input.ids)]:[];
    if(!all&&(!selected.length||selected.length>100||selected.some(value=>!id(value))))throw new WorkflowIssueError('Selectie de notificari invalida.');
    const cursor=String(input.cursor||'');if(cursor&&!id(cursor))throw new WorkflowIssueError('Cursor invalid.');
    const cutoff=input.cutoff?String(input.cutoff):this.now().toISOString();if(!Number.isFinite(Date.parse(cutoff)))throw new WorkflowIssueError('Data invalida.');
    const filter=`user_id="${actor.id}" && citit=false`+(all?` && created<="${new Date(cutoff).toISOString().replace('T',' ')}"${cursor?` && id>"${cursor}"`:''}`:` && (${selected.map(value=>`id="${value}"`).join(' || ')})`);
    const pageSize=all?10:100;
    const notes=await step('citirea notificărilor',()=>this.admin.collection('notificari').getList(1,pageSize,{filter:filter+(orderId?` && link~"/comenzi/${orderId}"`:''),sort:'id',fields:'id,user_id,link',skipTotal:true,requestKey:null}));
    const targeted=notes.items.filter(n=>!orderId||notificationOrderId(n.link)===orderId);
    const cleared=targeted.filter(n=>!this.blocking(n.link));
    if(cleared.length){
      const settings=await step('citirea limitei Batch',()=>this.admin.settings.getAll());
      const limit=Math.max(1,Math.min(5,Math.floor(Number(settings.batch?.maxRequests)||5)));
      for(let index=0;index<cleared.length;index+=limit){
        const chunk=cleared.slice(index,index+limit);
        if(settings.batch?.enabled){
          const batch=this.admin.createBatch();
          for(const note of chunk)batch.collection('notificari').update(note.id,{citit:true});
          try{await batch.send();continue;}catch(error){
            // A disabled/restricted batch endpoint or an invalid legacy row
            // must not hide the actual record validation error.
            if(![400,404,413].includes(status(error)))await step('salvarea lotului de notificări',async()=>{throw error;});
          }
        }
        // Same actor-scoped records and server credentials; no permission bypass.
        for(const note of chunk)await step('marcarea unei notificări ca citită',()=>this.admin.collection('notificari').update(note.id,{citit:true},{requestKey:null}));
      }
    }
    return{ok:true,ids:cleared.map(n=>n.id),skipped:targeted.length-cleared.length,cutoff,nextCursor:all&&notes.items.length===pageSize?notes.items.at(-1)!.id:''};
  }
  blocking(link:unknown) {return typeof link==='string'&&(link.includes('machine_alert=')||link.includes('workflow_alert=critical'));}
  async markRead(actor:Actor,input:Values) {if(!id(input.id))throw new WorkflowIssueError('Notificare invalidă.');const note=await this.admin.collection('notificari').getOne(String(input.id),{requestKey:null});if(note.user_id!==actor.id)throw new WorkflowIssueError('Notificarea nu aparține contului.',403);if(this.blocking(note.link))return{ok:true,requiresReview:true};await this.admin.collection('notificari').update(note.id,{citit:true},{requestKey:null});return{ok:true};}
  async drain(messageId?:string,channel?:'inapp') {
    const currentSettings=(await this.settings()).settings;
    const started=Date.now(),jobs=await this.admin.collection('notification_outbox').getList(1,50,{filter:`kind="job" && (state="pending" || state="sending") && due<="${this.now().toISOString().replace('T',' ')}"${messageId?` && data.messageId="${messageId}"`: ''}${channel?` && data.channel="${channel}"`:''}`,sort:'due,id',skipTotal:true,requestKey:null});let handled=0;
    for(const job of jobs.items){if(Date.now()-started>18000||Date.now()>this.deadline)break;
      const attempts=Number(job.attempts||0),batch=this.admin.createBatch(),next=new Date(this.now().getTime()+120000).toISOString();
      batch.collection('notification_outbox').create({id:centerId('claim',job.id,attempts),kind:'claim',data:{job:job.id,at:this.now().toISOString()}});batch.collection('notification_outbox').update(job.id,{state:'sending',attempts:attempts+1,due:next});try{await batch.send();}catch(e){if(await noRow(this.admin.collection('notification_outbox').getOne(centerId('claim',job.id,attempts),{requestKey:null})))continue;throw e;}
      const data=job.data as Message;let state='sent',error='';
      try{
        const currentRule=currentSettings.rules.find(r=>r.id===data.ruleId),allowed=data.test||currentRule?.enabled&&(data.channel!=='push'||currentRule.push)&&(data.channel!=='email'||currentRule.email);
        if(!allowed){state='skipped';error='Oprită prin configurare';}
        else if(data.quietScope&&(!currentRule?.delayMinutes||(await this.latestQuiet(data.quietScope))?.id!==data.quietId)){state='skipped';error='Înlocuită de o salvare mai recentă sau temporizarea a fost oprită';}
        else {
          const sound=data.test?data.sound:!!currentRule?.sound;
          const origin=await this.admin.collection('notification_outbox').getOne(centerId('origin',data.messageId),{requestKey:null});
          if(origin.data.sound!==sound)await this.admin.collection('notification_outbox').update(origin.id,{data:{...origin.data,sound}},{requestKey:null});
          // Store inbox first, even if the push job happened to sort before its
          // inbox sibling. A fast click can then mark the existing message read.
          const note=await this.createOnce('notificari',{id:data.messageId,user_id:job.user_id,text:`${data.title}\n${data.text}`,link:data.link,citit:false,tip:'info'});
          const t=data.channel==='inapp'?(x:string)=>x:await traducereFirma(this.admin);
          if(data.channel==='email'){
            const mail=await this.admin.send<{motiv?:string}>('/api/craftelis/notificari/email',{method:'POST',body:{user:job.user_id,titlu:t(data.title),text:t(data.text)},requestKey:null});if(mail.motiv){state='skipped';error=mail.motiv;}
          }
          if(data.channel==='push'){
            const reviewed=note.link?.includes('workflow_alert=critical')?note.link.includes('workflow_reviewed=1'):note.citit;
            if(reviewed){state='skipped';error='Notificarea a fost deja verificată';}
            else {
              const device=await this.admin.collection('notification_devices').getOne(data.device!,{requestKey:null});
              if(!device.active||device.user_id!==job.user_id){state='expired';}
              else await this.transport(device.data.subscription,{id:job.id,messageId:data.messageId,userId:job.user_id,token:this.signature(job.id,job.user_id),title:t(data.title),body:t(data.text),url:data.link,silent:!sound});
            }
          }
        }
      }catch(e){const code=Number((e as {statusCode?:number}).statusCode||status(e));error=data.channel==='email'?'E-mailul nu a putut fi trimis':code===404||code===410?'Abonament expirat':code===429?'Serviciul push limitează temporar trimiterile':code===503?'Serviciul push nu este configurat':'Trimitere eșuată temporar';if(data.channel==='push'&&[401,403,404,410].includes(code)){await this.admin.collection('notification_devices').update(data.device!,{active:false},{requestKey:null});state='expired';}else state=attempts>=7?'failed':'pending';}
      // Keep acknowledgements written by the service worker while send was in flight.
      const latest=await this.admin.collection('notification_outbox').getOne(job.id,{requestKey:null});
      await this.admin.collection('notification_outbox').update(job.id,{state,due:new Date(this.now().getTime()+Math.min(3600000,30000*2**attempts)).toISOString(),data:{...latest.data,error}},{requestKey:null});handled++;
    }return{processed:handled};
  }
  async retry(actor:Actor,input:Values) {await this.manage(actor);if(!id(input.id))throw new WorkflowIssueError('Trimitere invalidă.');const row=await this.admin.collection('notification_outbox').getOne(String(input.id),{requestKey:null});if((row.kind!=='job'&&!(row.kind==='cursor'&&row.data?.quiet))||row.state!=='failed')throw new WorkflowIssueError('Poți reîncerca doar o trimitere eșuată definitiv.');if(row.data?.quiet&&(await this.latestQuiet(String(row.data.scope)))?.id!==row.id)throw new WorkflowIssueError('Există o salvare mai recentă; această notificare nu se mai trimite.',409);await this.admin.collection('notification_outbox').update(row.id,{state:'pending',due:this.now().toISOString()},{requestKey:null});return{ok:true};}
  async put(record:Record<string,unknown> & {id:string}) { const batch=this.admin.createBatch();batch.collection('notification_outbox').upsert(record);await batch.send(); }
  async scanLegacy() {
    const settings=(await this.settings()).settings,rule=settings.rules.find(r=>r.enabled&&r.event==='sistem_existent');if(!rule)return{scanned:0};
    const cursorId=centerId('legacy-cursor'),cursor=await noRow(this.admin.collection('notification_outbox').getOne(cursorId,{requestKey:null}));
    if(!cursor&&!settings.activatedAt){await this.put({id:cursorId,kind:'cursor',data:{at:this.now().toISOString(),id:''}});return{scanned:0};}
    const since=String(cursor?.data?.at||settings.activatedAt).replace('T',' '),last=String(cursor?.data?.id||'');
    const notes=await this.admin.collection('notificari').getList(1,20,{filter:`created>"${since}" || (created="${since}" && id>"${last}")`,sort:'created,id',fields:'id,user_id,text,link,created',skipTotal:true,requestKey:null});
    let end:RecordModel|null=null;
    for(const note of notes.items){if(Date.now()>this.deadline)break;if(id(note.user_id)&&!await noRow(this.admin.collection('notification_outbox').getOne(centerId('origin',note.id),{requestKey:null})))await this.enqueue(note.user_id,rule,{mesaj:note.text},centerId('legacy',note.id),note.link,'',note.id);end=note;}
    if(end)await this.put({id:cursorId,kind:'cursor',data:{at:end.created,id:end.id}});return{scanned:notes.items.length};
  }
  scheduleFilter(rule:CenterRule,date:string){
    const clauses=rule.conditions.map(c=>{
      const field=({status:'status',prioritate:'prioritate',aprovizionare:'status_flux.aprovizionare'} as Record<string,string>)[c.field];
      if(field&&['eq','neq','contains'].includes(c.op))return this.admin.filter(`${field} ${c.op==='eq'?'=':c.op==='neq'?'!=':'~'} {:value}`,{value:c.value});
      if(c.field==='deadline_days'&&Number.isInteger(Number(c.value))&&c.op!=='contains'){
        const target=new Date(Date.parse(date)+Number(c.value)*86400000).toISOString().slice(0,10),after=new Date(Date.parse(target)+86400000).toISOString().slice(0,10),start=bucharestMidnight(target),end=bucharestMidnight(after);
        const comparison=c.op==='eq'?'termen_limita>={:start} && termen_limita<{:end}':c.op==='neq'?'(termen_limita<{:start} || termen_limita>={:end})':c.op==='lte'?'termen_limita<{:end}':'termen_limita>={:start}';
        return this.admin.filter(`termen_limita!="" && (${comparison})`,{start,end});
      }return '';
    });
    if(rule.match==='any'&&clauses.some(c=>!c))return '';
    return clauses.filter(Boolean).map(c=>`(${c})`).join(rule.match==='all'?' && ':' || ');
  }
  async scheduled() {
    const settings=(await this.settings()).settings,clock=bucharestClock(this.now());let queued=0;
    for(const rule of settings.rules.filter(r=>r.enabled&&r.event==='programat'&&r.weekdays.includes(clock.weekday)&&r.time<=clock.time)){
      const cursorId=centerId('schedule',rule.id,clock.date,JSON.stringify(rule)),cursor=await noRow(this.admin.collection('notification_outbox').getOne(cursorId,{requestKey:null}));if(cursor?.data?.done)continue;
      const sourceFilter=this.scheduleFilter(rule,clock.date),after=cursor?.data?.id?`id>"${cursor.data.id}"`:'';
      const orders=await this.admin.collection('comenzi').getList(1,40,{filter:['status!="cerere" && id !~ "mtj%"',sourceFilter&&`(${sourceFilter})`,after].filter(Boolean).join(' && '),sort:'id',fields:'id,ibee_id,numar,titlu,client,status,prioritate,termen_limita,status_flux,planificare_resurse,agent_vanzari_ref,tags_persoane,tags_utilaje',skipTotal:true,requestKey:null});
      let lastProcessed:RecordModel|null=null;
      for(const order of orders.items){if(Date.now()>this.deadline)break;const values=await this.context(order);if(centerMatches(rule,values))for(const uid of await this.recipients({...rule,includeActor:true},order,'')){await this.enqueue(uid,rule,values,centerId('scheduled',rule.id,clock.date,order.id),`/comenzi/${order.id}`);queued++;}lastProcessed=order;}
      await this.put({id:cursorId,kind:'cursor',data:{id:lastProcessed?.id||cursor?.data?.id||'',done:orders.items.length<40&&(!orders.items.length||lastProcessed?.id===orders.items.at(-1)?.id)}});
    }return{scheduled:queued};
  }
}
