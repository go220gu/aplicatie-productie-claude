import {workflowServerAccess} from '@/lib/server/workflowIssuesHttp';
import {readLoginSettings,saveLoginSettings,SettingsConflict} from '@/lib/server/loginSettings';

const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});

async function handle(request:Request,write:boolean) {
  const address=(value?:string)=>{
    const raw=value?.trim();
    if(!raw) return '';
    try{return new URL(raw.includes('://')?raw:'https://'+raw).href;}catch{return '';}
  };
  const client=address(process.env.NEXT_PUBLIC_POCKETBASE_URL);
  const target=address(process.env.POCKETBASE_URL||process.env.NEXT_PUBLIC_POCKETBASE_URL);
  const editable=process.env.ALLOW_AUTH_SETUP==='true' && !!client && client===target;
  if(write) {
    if(!editable) return reply({error:'Configurarea este blocată. Verifică ALLOW_AUTH_SETUP și adresele PocketBase, apoi reîncarcă pagina.'},403);
    const url=new URL(request.url);
    // Next.js rewrites loopback IPs to localhost in request.url. Host retains the browser's exact address.
    const host=request.headers.get('host');
    let expected=url.origin;
    if(url.hostname==='localhost' && host) {
      const suffix=url.port ? ':'+url.port : '';
      if(!['localhost','127.0.0.1','[::1]'].some(name=>host===name+suffix)) {
        return reply({error:'Adresa locală nu corespunde serverului. Verifică adresa și portul.'},403);
      }
      expected=url.protocol+'//'+host;
    }
    if(request.headers.get('origin')!==expected) {
      return reply({error:'Adresa paginii diferă de originea cererii. Redeschide pagina direct la adresa serverului.'},403);
    }
  }
  const actor=await workflowServerAccess.authenticate(request).catch(()=>null);
  if(!actor) return reply({error:'Verifică sesiunea.'},401);
  const roles=actor.client.authStore.record?.roluri;
  if(!(Array.isArray(roles)?roles.includes('admin'):roles==='admin')) return reply({error:'Acces rezervat administratorilor.'},403);
  try {
    const db=await workflowServerAccess.administrator();
    if(write) {
      const input=await workflowServerAccess.readBody(request,2048).catch(()=>null);
      if(!input) return reply({error:'Cerere invalidă.'},400);
      await saveLoginSettings(db,input);
      return reply({ok:true});
    }
    return reply({...await readLoginSettings(db),editable,host:target?new URL(target).host:"—"});
  } catch(error) {
    if(error instanceof SettingsConflict) return reply({error:error.message},409);
    return reply({error:write?'Nu am putut confirma salvarea. Reîncarcă pagina înainte de a reîncerca.':'Nu pot citi configurația. Verifică accesul tehnic PocketBase pe server.'},503);
  }
}
export function GET(request:Request){return handle(request,false);}
export function POST(request:Request){return handle(request,true);}
