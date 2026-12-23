import type {AuthCollectionModel,default as PocketBase} from 'pocketbase';

export class MailConfigError extends Error {}
const text=(value:unknown)=>typeof value==='string'?value.trim():'';
function validUrl(value:string) {
  try {
    const url=new URL(value);
    return url.protocol==='https:' && !url.username && !url.password && !url.search && !url.hash;
  } catch {return false;}
}
const escape=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");
const validEmail=(s:string)=>s.length<=254 && /^[^\s@<>;,]+@[^\s@<>;,]+\.[^\s@<>;,]+$/.test(s);
const approvedURL=()=>{
  const value=text(process.env.ACCOUNT_MAIL_APP_URL);
  return validUrl(value) && new URL(value).pathname==='/' ? new URL(value).origin : '';
};
const host=()=>text(process.env.ACCOUNT_SMTP_HOST);
export const canSetupMail=()=>process.env.ALLOW_MAIL_SETUP==='true';
const endpoint='/api/vertex-account-mail';
async function policy(db:PocketBase) {
  const result=await db.send<{policy:number;enabled:boolean}>(endpoint,{method:'GET',requestKey:null}).catch(()=>null);
  return result?.policy===1?result:null;
}

export async function mailInfo(db:PocketBase) {
  const [guard,settings,collection]=await Promise.all([policy(db),db.settings.getAll(),db.collections.getOne<AuthCollectionModel>('users')]);
  const {smtp,meta}=settings;
  const logo=collection.verificationTemplate.body.match(/data-vertex-logo="1" src="([^"]+)"/)?.[1]?.replaceAll('&amp;','&')||'';
  return {
    editable:canSetupMail(),policy:!!guard,enabled:guard?.enabled===true,smtp:!!smtp.enabled,
    host:host()||smtp.host||'',port:smtp.port||587,username:smtp.username||'',tls:!!smtp.tls,
    brand:meta.senderName||meta.appName,sender:meta.senderAddress,logo,url:approvedURL(),allowSMTP:!!host(),
    activeUrl:collection.verificationTemplate.body.match(/href="(https:\/\/[^/]+)\/confirmare-cont/)?.[1]||'',
  };
}

function templates(url:string,brand:string,logo:string) {
  const template=(action:string,title:string,intro:string,button:string)=>({
    subject:brand+' · '+title,
    body:'<!-- vertex-account-mail:on --><div style="max-width:520px;margin:auto;padding:28px;font:16px/1.6 Arial;color:#17233c">'+
      (logo?'<img data-vertex-logo="1" src="'+escape(logo)+'" alt="" style="max-width:160px;max-height:64px">':'')+
      '<p><b>'+escape(brand)+'</b></p><h2>'+title+'</h2><p>'+intro+'</p><p style="margin:30px 0">'+
      '<a style="color:white;background:#4338ca;padding:14px 18px;border-radius:8px" href="'+url+'/confirmare-cont#'+action+'={TOKEN}">'+button+'</a></p>'+
      '<p>Linkul este temporar. Dacă nu ai solicitat această operațiune, ignoră mesajul și nu distribui linkul.</p></div>',
  });
  return {
    verificationTemplate:template('verificare','Verifică adresa de e-mail','Confirmă că această adresă îți aparține.','Confirmă adresa'),
    confirmEmailChangeTemplate:template('asociere','Asociază adresa de e-mail','Confirmă adresa nouă folosind parola contului tău.','Continuă asocierea'),
    resetPasswordTemplate:template('resetare','Resetarea parolei','Ai solicitat o parolă nouă pentru contul tău.','Alege o parolă nouă'),
  };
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
  await db.settings.update(patch);
  await db.collections.update('users',templates(url,brand,logo));
  if(!(await policy(db))?.enabled)throw new MailConfigError('Verifică starea serviciului înainte de a trimite mesaje.');
}
