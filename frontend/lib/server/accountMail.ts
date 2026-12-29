import {traducereFirma,peste} from './traducere';
import {templates,parseDesign,savedDesign,kinds,NOTA,type Kind} from '../mailDesign';
import type {AuthCollectionModel,default as PocketBase} from 'pocketbase';

export class MailConfigError extends Error {}
const text=(value:unknown)=>typeof value==='string'?value.trim():'';
const validEmail=(s:string)=>s.length<=254 && /^[^\s@<>;,"]+@[^\s@<>;,"]+\.[^\s@<>;,"]+$/.test(s);
const PORTS=[465,587,2525,25];
export const canSetupMail=()=>process.env.ALLOW_MAIL_SETUP==='true';
const active=async(db:PocketBase)=>(await db.send<{email:boolean}>('/api/craftelis/cont/stare',{method:'GET',requestKey:null}).catch(()=>null))?.email===true;
/** Mesajele serverelor de e-mail, traduse în ce are de făcut administratorul. */
export function explainMail(raw:string,host:string){
  if(/53[0-9]|authentication|username and password|credentials/i.test(raw)) return /gmail|google/i.test(host)?'Google a refuzat autentificarea. Folosește o parolă de aplicație din 16 litere, nu parola contului.':/office365|outlook/i.test(host)?'Microsoft a refuzat autentificarea. Pentru contul folosit trebuie permisă „Authenticated SMTP” în Microsoft 365.':'Serverul de e-mail a refuzat utilizatorul sau parola.';
  if(/no such host|lookup/i.test(raw)) return 'Serverul '+host+' nu a fost găsit. Verifică numele lui și conexiunea la internet.';
  if(/timeout|refused|unreachable|EOF|reset/i.test(raw)) return 'Serverul '+host+' nu răspunde pe portul ales. Încearcă alt port sau verifică firewall-ul.';
  if(/certificate|tls|x509/i.test(raw)) return 'Conexiunea sigură cu '+host+' nu a reușit. Încearcă celălalt port sau verifică numele serverului.';
  if(/55[0-9]|sender|relay/i.test(raw)) return 'Serverul nu acceptă mesajul. Adresa expeditorului trebuie să fie a contului folosit la conectare.';
  return 'Mesajul nu a putut fi trimis. Verifică serverul, adresa și parola.';
}

export async function mailInfo(db:PocketBase) {
  const [settings,enabled]=await Promise.all([db.settings.getAll(),active(db)]),{smtp,meta}=settings;
  return {editable:canSetupMail(),enabled,configured:!!smtp.host&&smtp.host!=='smtp.example.com',host:smtp.host||'',port:smtp.port||587,username:smtp.username||'',brand:meta.senderName||meta.appName||'',sender:/example\.com$/.test(meta.senderAddress||'')?'':meta.senderAddress||''};
}

export async function designInfo(db:PocketBase){
  const c=await db.collections.getOne<AuthCollectionModel>('users');
  return {design:peste(savedDesign(c as Record<Kind,{body:string}>),await traducereFirma(db)),revision:c.updated,brand:(await db.settings.getAll()).meta.senderName,ready:await active(db)};
}

export async function customize(db:PocketBase,input:Record<string,unknown>,actor:{email?:string;verified?:boolean}){
  const current=await designInfo(db);
  if(!current.ready || input.revision!==current.revision)throw new MailConfigError('Pornește trimiterea de e-mailuri sau reîncarcă pagina înainte de a continua.');
  if(input.action==='test' && kinds.includes(input.kind as Kind)){
    if(!actor.verified||!actor.email)throw new MailConfigError('Verifică mai întâi adresa ta în Contul meu.');
    await db.settings.testEmail('users',actor.email,input.kind==='resetPasswordTemplate'?'password-reset':'verification');
    return;
  }
  if(input.action!=='save')throw new MailConfigError('Acțiune necunoscută.');
  let design;
  try {design=parseDesign(input.design);} catch {throw new MailConfigError('Verifică textele, variabilele și adresa logo-ului.');}
  await db.collections.update('users',templates(current.brand,design,(await traducereFirma(db))(NOTA)));
}

export async function configureMail(db:PocketBase,input:Record<string,unknown>) {
  if (!canSetupMail() || input.confirm!==true) throw new MailConfigError('Configurarea e-mailului nu este permisă pe acest server.');
  const current=await db.settings.getAll();
  if(input.action==='disable'){await db.settings.update({smtp:{...current.smtp,enabled:false}});return;}
  if(input.action!=='connect')throw new MailConfigError('Operație necunoscută.');
  const host=text(input.host).toLowerCase(),port=Number(input.port),username=text(input.username),sender=text(input.sender)||username,brand=text(input.brand),to=text(input.to),password=typeof input.password==='string'?input.password.trim():'';
  if(!/^(?=.{3,253}$)[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(host)||!PORTS.includes(port))throw new MailConfigError('Verifică serverul de e-mail și portul.');
  if(!username)throw new MailConfigError('Scrie contul de e-mail din care se trimite.');
  if(!validEmail(sender))throw new MailConfigError('Verifică adresa expeditorului.');
  if(!brand||brand.length>80||/[\r\n<>{}]/.test(brand))throw new MailConfigError('Verifică numele afișat al expeditorului.');
  if(!validEmail(to))throw new MailConfigError('Scrie adresa la care trimitem mesajul de probă.');
  const same=current.smtp.host===host&&current.smtp.username===username;
  if(!password&&!same)throw new MailConfigError('Scrie parola.');
  // Parola salvată nu se poate citi înapoi; când rămâne aceeași, câmpul nu se trimite.
  const smtp:Record<string,unknown>={enabled:true,host,port,username,tls:port===465,authMethod:'PLAIN',localName:''};
  if(password)smtp.password=/gmail\.com$/.test(host)?password.replace(/\s/g,''):password;
  const c=await db.collections.getOne<AuthCollectionModel>('users');
  await db.settings.update({meta:{...current.meta,senderName:brand,senderAddress:sender},smtp});
  const t=await traducereFirma(db);await db.collections.update('users',templates(brand,peste(savedDesign(c as Record<Kind,{body:string}>),t),t(NOTA)));
  const test=await db.send<{ok:boolean;eroare?:string}>('/api/craftelis/cont/proba',{method:'POST',body:{catre:to},requestKey:null}).catch(()=>({ok:false,eroare:''}));
  if(!test.ok){
    // Rămâne pornit numai ce funcționa înainte.
    await db.settings.update({meta:current.meta,smtp:password?{...current.smtp,enabled:false}:{...current.smtp}});
    throw new MailConfigError(explainMail(test.eroare||'',host));
  }
}
