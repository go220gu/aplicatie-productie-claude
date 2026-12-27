import {workflowServerAccess} from '@/lib/server/workflowIssuesHttp';
import {canSetupMail,configureMail,customize,designInfo,mailInfo,MailConfigError} from '@/lib/server/accountMail';

const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});

async function handle(request:Request,write:boolean) {
  const url=new URL(request.url);
  const design=url.searchParams.get('view')==='design';
  const local=url.hostname==='localhost';
  const host=request.headers.get('host');
  if(write){
    if(!design&&!canSetupMail())return reply({error:'Configurarea e-mailului este blocată pe server.'},403);
    const pbOrigin=(value?:string)=>{
      const raw=value?.trim();
      if(!raw)return '';
      try{return new URL(raw.includes('://')?raw:'https://'+raw).href;}catch{return '';}
    };
    const publicBase=pbOrigin(process.env.NEXT_PUBLIC_POCKETBASE_URL);
    if(!publicBase || publicBase!==pbOrigin(process.env.POCKETBASE_URL||process.env.NEXT_PUBLIC_POCKETBASE_URL)){
      return reply({error:'Adresele PocketBase ale interfeței și serverului trebuie să coincidă.'},403);
    }
    const suffix=url.port?':'+url.port:'';
    const expected=local && host && ['localhost','127.0.0.1','[::1]'].some(name=>name+suffix===host)?url.protocol+'//'+host:url.origin;
    if(request.headers.get('origin')!==expected || (!local && url.protocol!=='https:'))return reply({error:'Verifică adresa și conexiunea securizată.'},403);
  }
  const actor=await workflowServerAccess.authenticate(request).catch(()=>null);
  if(!actor)return reply({error:'Verifică sesiunea.'},401);
  const roles=actor.client.authStore.record?.roluri;
  if(!(Array.isArray(roles)?roles.includes('admin'):roles==='admin'))return reply({error:'Acces rezervat administratorilor.'},403);
  try{
    const db=await workflowServerAccess.administrator();
    if(write){
      const input=await workflowServerAccess.readBody(request,design?24576:8192).catch(()=>null);
      if(!input)return reply({error:'Cerere invalidă.'},400);
      if(design)await customize(db,input,{email:actor.client.authStore.record?.email,verified:actor.client.authStore.record?.verified});
      else await configureMail(db,input);
      return reply({ok:true});
    }
    return reply(design?await designInfo(db):await mailInfo(db));
  }catch(error){
    if(error instanceof MailConfigError)return reply({error:error.message},409);
    return reply({error:'Operația nu a fost confirmată. Verifică setările SMTP și starea din PocketBase înainte de a reîncerca.'},503);
  }
}
export function GET(request:Request){return handle(request,false);}
export function POST(request:Request){return handle(request,true);}
