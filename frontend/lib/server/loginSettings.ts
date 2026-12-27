import type PocketBase from 'pocketbase';
import type {AuthCollectionModel} from 'pocketbase';
import { LOGIN_PATTERN, loginMode, type LoginSettings } from '../loginIdentity';

const index = "CREATE UNIQUE INDEX idx_users_login_name ON users (login_name COLLATE NOCASE) WHERE login_name != ''";
export class SettingsConflict extends Error {}

async function inspect(db:PocketBase) {
  const schema=await db.collections.getOne<AuthCollectionModel>('users');
  const login=schema.fields.find(f=>f.name==='login_name');
  const password=schema.fields.find(f=>f.name==='password');
  const mode=loginMode(schema.passwordAuth.identityFields);
  const fields='id,verified,emailVisibility,email'+(login?',login_name':'');
  const users=await db.collection('users').getFullList({fields,requestKey:null});
  const valid=new RegExp(LOGIN_PATTERN);
  const missing=users.filter(user=>!valid.test(String(user.login_name||''))).length;
  let blocked='';
  if (!schema.passwordAuth.enabled || mode==='custom' || !password || !schema.fields.some(f=>f.name==='email')) {
    blocked='Configurarea curentă folosește alte metode de autentificare. Este necesară verificarea manuală.';
  } else if (schema.authRule==null || !['','dezactivat != true'].includes(schema.authRule.trim()) || schema.mfa.enabled || schema.otp.enabled) {
    blocked='Există reguli de autentificare, OTP sau MFA active. Verifică manual compatibilitatea cu utilizatorii fără e-mail.';
  } else if ((login && (login.type!=='text' || login.hidden || login.pattern!==LOGIN_PATTERN || mode==='legacy')) || (!login && mode!=='legacy')) {
    blocked='Câmpul login_name nu corespunde configurației aplicației. Nu a fost modificat.';
  }
  const settings:LoginSettings={
    mode,min: Number(password?.min)||8,missing,total:users.length,
    verified:users.filter(u=>u.email && u.verified).length,
    publicEmails:users.filter(u=>u.email && u.emailVisibility).length,
    mailAlerts:schema.authAlert.enabled,mfa:schema.mfa.enabled,blocked,revision:schema.updated,
  };
  return {schema,settings};
}

export async function readLoginSettings(db:PocketBase) {
  return (await inspect(db)).settings;
}

export async function saveLoginSettings(db:PocketBase,input:Record<string,unknown>) {
  const {schema,settings}=await inspect(db);
  if (settings.blocked) throw new SettingsConflict(settings.blocked);
  if (settings.revision!==input.revision) throw new SettingsConflict('Configurația s-a schimbat. Reîncarcă pagina.');
  if (settings.mailAlerts && input.disableAlerts!==true) throw new SettingsConflict('Confirmă oprirea alertelor automate de conectare pentru conturile vechi.');
  const {mode,min}=input;
  if (input.confirm!==true || (mode!=='mixed' && mode!=='local') || typeof min!=='number' ||
      !Number.isInteger(min) || min<Math.max(8,settings.min) || min>128) {
    throw new SettingsConflict('Verifică modul, lungimea parolei și confirmarea.');
  }
  if (mode==='local' && settings.missing) throw new SettingsConflict('Completează mai întâi numele de utilizator pentru toate conturile.');
  const fields:Record<string,unknown>[]=schema.fields.map(field=>{
    if (field.name==='password') return {...field,min};
    if (field.name==='email') return {...field,required:false};
    if (field.name==='login_name') return {...field,required:mode==='local'};
    return field;
  });
  const indexes=[...schema.indexes];
  if (!schema.fields.some(f=>f.name==='login_name')) {
    fields.push({name:'login_name',type:'text',min:3,max:48,pattern:LOGIN_PATTERN,required:mode==='local'});
    indexes.push(index);
  }
  await db.collections.update(schema.id,{
    ...(settings.mailAlerts ? {authAlert:{...schema.authAlert,enabled:false}} : {}),
    fields,indexes,passwordAuth:{enabled:true,identityFields:mode==='local'?['login_name']:['email','login_name']},
  });
}
