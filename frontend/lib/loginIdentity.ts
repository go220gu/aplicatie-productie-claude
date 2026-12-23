export type LoginMode = 'legacy' | 'mixed' | 'local' | 'custom';
export const LOGIN_PATTERN = '^[a-z0-9][a-z0-9._-]{2,47}$';
export function loginMode(fields: string[]): LoginMode {
  if (fields.length===1 && fields[0]==='email') return 'legacy';
  if (fields.length===1 && fields[0]==='login_name') return 'local';
  if (fields.length===2 && fields.includes('email') && fields.includes('login_name')) return 'mixed';
  return 'custom';
}
export function normalizeIdentity(value:string) {
  const clean=value.trim();
  return clean.includes('@') ? clean : clean.toLowerCase();
}
export type LoginSettings = {
  mode:LoginMode; min:number; missing:number; total:number; verified:number;
  publicEmails:number; blocked:string; mailAlerts:boolean; mfa:boolean; revision:string;
};
export function identityPatch(mode:LoginMode,login:string,email:string,original?:{login_name?:string;email?:string;emailVisibility?:boolean}) {
  const address=email.trim();
  const name=login.trim().toLowerCase();
  const modern=mode==='local'||mode==='mixed';
  const keepLegacy=mode==='mixed' && original && !original.login_name && !name && !!(address || original.email===undefined);
  if (modern && !keepLegacy && !new RegExp(LOGIN_PATTERN).test(name)) {
    throw Error('Numele trebuie să aibă 3–48 de caractere, să înceapă cu o literă sau cifră și să conțină doar a–z, 0–9, punct, cratimă sau _.');
  }
  if (!modern && !address && (!original || original.email!==undefined)) throw Error('Completează adresa de e-mail.');
  // Never clear a hidden address or republish a private address during a role edit.
  return {
    ...(modern && name && name!==original?.login_name ? {login_name:name}:{}),
    ...(!original || address!==(original.email||'') ? {email:address,emailVisibility:false}:{}),
    ...(modern && original?.emailVisibility ? {emailVisibility:false}:{}),
  };
}
