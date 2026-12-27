import {templates,parseDesign,savedDesign,kinds,type Kind} from '../mailDesign';
import type {AuthCollectionModel,default as PocketBase} from 'pocketbase';

export class MailConfigError extends Error {}
const text=(value:unknown)=>typeof value==='string'?value.trim():'';
function validUrl(value:string) {
  try {
    const url=new URL(value);
    return url.protocol==='https:' && !url.username && !url.password && !url.search && !url.hash;
  } catch {return false;}
}
const validEmail=(s:string)=>s.length<=254 && /^[^\s@<>;,]+@[^\s@<>;,]+\.[^\s@<>;,]+$/.test(s);
const approvedURL=()=>{
  const value=text(process.env.ACCOUNT_MAIL_APP_URL);
  return validUrl(value) && new URL(value).pathname==='/' ? new URL(value).origin : '';
};
const host=()=>text(process.env.ACCOUNT_SMTP_HOST);
export const canSetupMail=()=>process.env.ALLOW_MAIL_SETUP==='true';
const endpoint='/api/vertex-account-mail';
async function policy(db:PocketBase) {
  const result=await db.send<{policy:number;enabled:boolean;privateEmails?:boolean}>(endpoint,{method:'GET',requestKey:null}).catch(()=>null);
  return result?.policy===1?result:null;
}

export async function mailInfo(db:PocketBase) {
  const [guard,settings,collection]=await Promise.all([policy(db),db.settings.getAll(),db.collections.getOne<AuthCollectionModel>('users')]);
  const {smtp,meta}=settings;
  const logo=collection.verificationTemplate.body.match(/data-vertex-logo="1" src="([^"]+)"/)?.[1]?.replaceAll('&amp;','&')||'';
  return {
    editable:canSetupMail(),privateEmails:guard?.privateEmails===true,policy:!!guard,enabled:guard?.enabled===true,smtp:!!smtp.enabled,
    host:host()||smtp.host||'',port:smtp.port||587,username:smtp.username||'',tls:!!smtp.tls,
    brand:meta.senderName||meta.appName,sender:meta.senderAddress,logo,url:approvedURL(),allowSMTP:!!host(),
    activeUrl:collection.verificationTemplate.body.match(/href="(https:\/\/[^/]+)\/confirmare-cont/)?.[1]||'',
  };
}


export async function designInfo(db:PocketBase){
  const c=await db.collections.getOne<AuthCollectionModel>('users');
  const body=c.verificationTemplate.body;
  const logo=body.match(/data-vertex-logo="1" src="([^"]+)"/)?.[1]?.replaceAll('&amp;','&')||'';
  const brand=(await db.settings.getAll()).meta.senderName;
  const url=approvedURL();
  const ready=!!url && !!(await policy(db))?.enabled && kinds.every(k=>c[k].body.includes('href="'+url+'/confirmare-cont#'));
  return {design:savedDesign(c,logo),revision:c.updated,brand,ready};
}

export async function customize(db:PocketBase,input:Record<string,unknown>,actor:{email?:string;verified?:boolean}){
  const current=await designInfo(db);
  if(!current.ready || input.revision!==current.revision)throw new MailConfigError('Verifică activarea serviciului și adresa aplicației. Reîncarcă pagina înainte de a continua.');
  if(input.action==='test' && kinds.includes(input.kind as Kind)){
    if(!actor.verified||!actor.email)throw new MailConfigError('Verifică mai întâi adresa ta în Contul meu.');
    const types={verificationTemplate:'verification',confirmEmailChangeTemplate:'email-change',resetPasswordTemplate:'password-reset'};
    await db.settings.testEmail('users',actor.email,types[input.kind as Kind]);
    return;
  }
  if(input.action!=='save')throw new MailConfigError('Acțiune necunoscută.');
  let design;
  try {design=parseDesign(input.design);} catch {throw new MailConfigError('Verifică textele, variabilele și adresa logo-ului.');}
  await db.collections.update('users',templates(approvedURL(),current.brand,design));
}

export async function configureMail(db:PocketBase,input:Record<string,unknown>) {
  if (!canSetupMail() || input.confirm!==true) throw new MailConfigError('Confirmă operația și verifică permisiunea de configurare pe server.');
  const guard=await policy(db);
  if(!guard)throw new MailConfigError('Instalează mai întâi extensia account_mail.pb.js în PocketBase.');
  if(input.action==='disable'){
    const c=await db.collections.getOne<AuthCollectionModel>('users');
    await db.collections.update(c.id,{resetPasswordTemplate:{...c.resetPasswordTemplate,
      body:c.resetPasswordTemplate.body.replaceAll('vertex-account-mail:on','vertex-account-mail:off')}});
    return;
  }
  if(input.action==='test'){
    const to=text(input.to);
    if(!validEmail(to))throw new MailConfigError('Completează adresa de test.');
    if(!guard.enabled)throw new MailConfigError('Activează mai întâi serviciul.');
    await db.settings.testEmail('users',to,'verification');
    return;
  }
  if(input.action!=='enable')throw new MailConfigError('Operație necunoscută.');
  const url=approvedURL(),brand=text(input.brand),sender=text(input.sender),logo=text(input.logo);
  if(!url)throw new MailConfigError('Configurează adresa HTTPS publică a aplicației pe server.');
  if(!brand || brand.length>80 || /[\r\n<>{}]/.test(brand) || !validEmail(sender)) throw new MailConfigError('Verifică numele firmei și expeditorul.');
  if(logo && (!validUrl(logo)||logo.length>1000||/[{}]/.test(logo)))throw new MailConfigError('Folosește o adresă HTTPS publică pentru logo.');
  const current=await db.settings.getAll();
  const patch:Record<string,unknown>={meta:{...current.meta,senderName:brand,senderAddress:sender}};
  if(input.replaceSMTP===true) {
    const username=text(input.username),password=typeof input.password==='string'?input.password:'';
    if(!host() || !username || !password || ![465,587,2525].includes(Number(input.port))) throw new MailConfigError('Verifică serverul SMTP, portul și datele de conectare.');
    patch.smtp={enabled:true,host:host(),port:Number(input.port),username,password,tls:Number(input.port)===465,authMethod:'PLAIN'};
  } else if(!current.smtp.enabled) throw new MailConfigError('Activează SMTP în PocketBase sau configurează un furnizor nou.');
  const design=savedDesign(await db.collections.getOne<AuthCollectionModel>('users'));
  await db.settings.update(patch);
  await db.collections.update('users',templates(url,brand,{...design,logo}));
  if(!(await policy(db))?.enabled)throw new MailConfigError('Verifică starea serviciului înainte de a trimite mesaje.');
}
