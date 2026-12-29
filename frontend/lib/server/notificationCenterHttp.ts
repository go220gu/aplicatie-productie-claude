import webPush from 'web-push';
import { timingSafeEqual, createECDH } from 'node:crypto';
import { workflowServerAccess } from './workflowIssuesHttp';
import { NotificationCenterService, centerId, type PushSubscriptionData } from './notificationCenterService';
import { WorkflowIssueError } from './workflowIssuesService';
import { notificationCronHealthy } from '../notificationSync';
const envEnabled = () => process.env.NOTIFICATIONS_V2_ENABLED === 'true';
const publicKey = () => process.env.VAPID_PUBLIC_KEY || process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '';
const privateKey = () => process.env.VAPID_PRIVATE_KEY || '';
const subject = () => process.env.VAPID_SUBJECT || process.env.NEXT_PUBLIC_APP_URL || '';
export function vapidConfigured() {
  try {
    const ec=createECDH('prime256v1');ec.setPrivateKey(Buffer.from(privateKey(),'base64url'));
    const pub=Buffer.from(publicKey(),'base64url');
    const contact=subject().startsWith('mailto:')?/^mailto:[^\s@]+@[^\s@]+$/.test(subject()):new URL(subject()).protocol==='https:';
    return contact&&pub.length===65&&ec.getPublicKey().equals(pub);
  } catch { return false; }
}
export async function centerTransport(subscription: PushSubscriptionData,payload:unknown) {
  if(!vapidConfigured())throw Object.assign(Error('Push not configured'),{status:503});
  await webPush.sendNotification(subscription,JSON.stringify(payload),{TTL:86400,urgency:'high',timeout:6000,vapidDetails:{subject:subject(),publicKey:publicKey(),privateKey:privateKey()}});
}
export function notificationCenterHandlers(deps=workflowServerAccess,transport=centerTransport) {
  const handle=async(request:Request)=>{
    const json=(data:unknown,code=200)=>Response.json(data,{status:code,headers:{'Cache-Control':'no-store'}});
    let stage='verificarea cererii';
    try{
      const origin=request.headers.get('origin');if(origin&&origin!==new URL(request.url).origin)throw new WorkflowIssueError('Origine nepermisă.',403);
      const path=new URL(request.url).pathname.replace(/^\/api\/notification-center\/?/,'').replace(/\/$/,'');
      if(path==='cron'){
        const token=process.env.CRON_SECRET||'',received=Buffer.from(request.headers.get('authorization')||''),expected=Buffer.from('Bearer '+token);
        if(token.length<32||received.length!==expected.length||!timingSafeEqual(received,expected))throw new WorkflowIssueError('Cron neautorizat.',401);
      }
      stage='autentificarea utilizatorului';
      const actor=path==='cron'||path==='receipt'?null:await deps.authenticate(request);
      if(!envEnabled()&&!['admin','config','import'].includes(path)){if(!path||path==='events')return json({enabled:false,handled:false});throw new WorkflowIssueError('Activează NOTIFICATIONS_V2_ENABLED pe server pentru acest test sau dispozitiv.',503);}
      stage='autentificarea serverului';
      const admin=await deps.administrator(),secret=privateKey()||process.env.CRON_SECRET||'',service=new NotificationCenterService(admin,transport,secret);
      if(path==='receipt') {if(request.method!=='POST'||!secret)throw new WorkflowIssueError('Confirmări indisponibile.',503);return json(await service.receipt(await deps.readBody(request)));}
      if(path==='admin'){
        if(request.method!=='GET')throw new WorkflowIssueError('Metodă neacceptată.',405);
        await service.manage(actor!);
        for(const[name,required]of Object.entries({notification_center_config:['revision','data'],notification_devices:['user_id','data','active','endpoint_hash'],notification_outbox:['kind','user_id','state','attempts','due','data','displayed_at','opened_at']})){
          const schema=await admin.collections.getOne(name);const missing=required.filter(field=>!schema.fields.some(f=>f.name===field));if(missing.length)throw new WorkflowIssueError(`Colecția ${name} este incompletă. Lipsesc: ${missing.join(', ')}. Reimportă schema prin Merge, fără ștergeri.`,503);
          if([schema.listRule,schema.viewRule,schema.createRule,schema.updateRule,schema.deleteRule].some(rule=>rule!==null))throw new WorkflowIssueError(`Colecția ${name} trebuie să aibă toate regulile API Locked (null).`,503);
        }
        const heartbeat=await admin.collection('notification_outbox').getOne(centerId('cron-heartbeat'),{requestKey:null}).catch(e=>{if(e.status===404)return null;throw e;});
        return json({...await service.panel(actor!),serverEnabled:envEnabled(),pushConfigured:vapidConfigured(),lastCron:heartbeat?.data?.at||null});
      }
      if(path==='import'&&request.method==='GET')return json(await service.importLegacy(actor!));
      if(path==='config'&&request.method==='POST')return json(await service.save(actor!,await deps.readBody(request)));
      if(path==='clear'&&request.method==='POST'){
        stage='validarea cererii de curățare';
        return json(await service.clearInbox(actor!,await deps.readBody(request)));
      }
      const config=await service.settings();
      service.useConfiguration(config);
      const cronHealthy=async()=>{
        const heartbeat=await admin.collection('notification_outbox').getOne(centerId('cron-heartbeat'),{fields:'data',requestKey:null}).catch(e=>{if(e.status===404)return null;throw e;});
        return notificationCronHealthy(heartbeat?.data?.at);
      };
      if(path==='history'&&request.method==='GET'){const page=Number(new URL(request.url).searchParams.get('page')||1);if(!Number.isInteger(page)||page<1||page>10000)throw new WorkflowIssueError('Pagina invalida.');return json({items:await service.inbox(actor!,page,true)});}
      if(!path&&request.method==='GET')return json({enabled:true,paused:!config.settings.enabled,cronHealthy:await cronHealthy(),pushConfigured:vapidConfigured(),publicKey:publicKey(),inbox:await service.inbox(actor!)});
      if(!config.settings.enabled&&['events','pulse','cron'].includes(path))return json({enabled:true,handled:true,paused:true});
      if(['cron','pulse'].includes(path)){
        if(path==='pulse'&&request.method!=='POST')throw new WorkflowIssueError('Metodă neacceptată.',405);
        // Also protects against old tabs still sending a pulse every 15 seconds.
        // Only a successful cron run renews this heartbeat; browser recovery does not.
        if(path==='pulse'&&await cronHealthy())return json({ok:true,skipped:true,cronHealthy:true});
        // Stable bucket plus per-job transaction claims prevents concurrent tabs
        // from sending a job at the same time. A later bucket recovers a crash.
        let acquired=true;try{await admin.collection('notification_outbox').create({id:centerId('maintenance',Math.floor(Date.now()/15000)),kind:'claim',data:{at:new Date().toISOString()}},{requestKey:null});}catch(e){if((e as {status:number}).status===400)acquired=false;else throw e;}
        if(!acquired)return json({ok:true,busy:true});
        const notices=await service.notices(),delayed=await service.delayed(),scheduled=await service.scheduled(),summaries=await service.summaries(),legacy=await service.scanLegacy(),drained=await service.drain();
        if(path==='cron')await service.put({id:centerId('cron-heartbeat'),kind:'cursor',data:{at:new Date().toISOString()}});
        const old=await admin.collection('notification_outbox').getList(1,20,{filter:`kind="claim" && created<"${new Date(Date.now()-7*86400000).toISOString().replace('T',' ')}"`,fields:'id',skipTotal:true,requestKey:null});if(old.items.length){const cleanup=admin.createBatch();for(const row of old.items)cleanup.collection('notification_outbox').delete(row.id);await cleanup.send();}
        return json({...notices,...summaries,...legacy,...scheduled,...delayed,...drained});
      }
      if(request.method!=='POST')throw new WorkflowIssueError('Metodă neacceptată.',405);
      const input=await deps.readBody(request);
      if(path==='device')return json(input.action==='remove'?await service.unregister(actor!,input):await service.register(actor!,input));
      if(path==='read')return json(await service.markRead(actor!,input));
      if(path==='events'){const result=await service.event(actor!,input);if(!('ignored' in result && result.ignored))await service.drain();return json(result);}
      if(path==='test'){const result=await service.test(actor!,input);await service.drain(result.messageId);return json(result);}
      if(path==='retry')return json(await service.retry(actor!,input));
      throw new WorkflowIssueError('Ruta nu există.',404);
    }catch(e){if(e instanceof WorkflowIssueError)return json({error:e.message,...typeof (e as WorkflowIssueError & {retryable?:boolean}).retryable==='boolean'?{retryable:(e as WorkflowIssueError & {retryable?:boolean}).retryable}:{}},e.status);if(new URL(request.url).pathname.endsWith('/clear'))return json({error:`Cur\u0103\u021barea s-a oprit la \u201e${stage}\u201d (PocketBase ${Number((e as {status?:number}).status)||'conexiune'}).`},503);console.error('Notification center request failed',{status:Number((e as {status?:number}).status)||500,path:new URL(request.url).pathname});return json({error:Number((e as {status?:number}).status)===404?'Înregistrarea nu mai există. Reîncarcă pagina.':'Operațiunea nu a reușit. Verifică legătura cu serverul și încearcă din nou.'},503);}
  };return{GET:handle,POST:handle};
}
