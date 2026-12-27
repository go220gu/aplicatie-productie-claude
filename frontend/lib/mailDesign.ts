export const kinds=['verificationTemplate','confirmEmailChangeTemplate','resetPasswordTemplate'] as const;
export type Kind=typeof kinds[number];
export const actions={verificationTemplate:'verificare',confirmEmailChangeTemplate:'asociere',resetPasswordTemplate:'resetare'};
export const titles={verificationTemplate:'Verificarea adresei',confirmEmailChangeTemplate:'Schimbarea adresei',resetPasswordTemplate:'Resetarea parolei'};
function message(title:string,body:string,button:string){
  return {subject:'{firma} · '+title,title,body,button};
}
export function defaults(logo=''){
  return {
    logo,company:'',color:'#4338ca',signature:'Echipa {firma}',contact:'',
    verificationTemplate:message('Verifică adresa de e-mail','Confirmă că această adresă îți aparține.','Confirmă adresa'),
    confirmEmailChangeTemplate:message('Asociază adresa de e-mail','Confirmă adresa nouă folosind parola contului tău.','Continuă asocierea'),
    resetPasswordTemplate:message('Resetarea parolei','Ai solicitat o parolă nouă pentru contul tău.','Alege o parolă nouă'),
  };
}
export type Design=ReturnType<typeof defaults>;
export function parseDesign(raw:unknown):Design{
  const result=defaults();
  const read=(obj:unknown,key:string,max:number,optional=false,multi=false)=>{
    const value=(obj as Record<string,unknown>)?.[key];
    if(typeof value!=='string'||value.length>max||(!optional&&!value.trim())||
      /[<>{}\x00-\x08\x0b-\x1f\x7f]/.test(value.replace(/\{(firma|nume)\}/g,''))||(!multi&&/\n/.test(value)))throw Error('Verifică textele și variabilele.');
    return value.trim();
  };
  result.company=read(raw,'company',80,true);
  if(/[{}]/.test(result.company))throw Error('Folosește numele firmei fără variabile.');
  result.color=read(raw,'color',7);
  if(!/^#[a-f0-9]{6}$/i.test(result.color))throw Error('Culoare invalidă.');
  result.logo=read(raw,'logo',1000,true);
  if(result.logo){
    let u;
    try{u=new URL(result.logo);}catch{}
    if(!u||u.protocol!=='https:'||u.username||u.password||/[{}"\s]/.test(result.logo))throw Error('Logo-ul necesită o adresă HTTPS publică.');
  }
  result.contact=read(raw,'contact',160,true);
  result.signature=read(raw,'signature',200,true,true);
  for(const key of kinds){
    const row=(raw as Design)[key];
    result[key]={subject:read(row,'subject',140),title:read(row,'title',100),body:read(row,'body',900,false,true),button:read(row,'button',48)};
    if(result[key].subject.includes('{nume}'))throw Error('În subiect folosește doar {firma}.');
  }
  return result;
}
export function savedDesign(collection:Record<Kind,{body:string}>,logo=''){
  const design=defaults(logo);
  for(const key of kinds){
    const encoded=collection[key].body.match(/data-vertex-design="([^"]+)"/)?.[1];
    if(!encoded)continue;
    const value=JSON.parse(decodeURIComponent(encoded));
    if(key==='verificationTemplate')Object.assign(design,{company:value.company,color:value.color,signature:value.signature,contact:value.contact,logo:value.logo});
    design[key]=value[key];
  }
  return parseDesign(design);
}
export function renderMail(d:Design,key:Kind,brand:string,url:string,preview=false){
  brand=d.company||brand;
  const row=d[key];
  const escape=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const html=(s:string)=>escape(s).replaceAll('{firma}',()=>escape(brand)).replaceAll('{nume}',preview?'Alex':'{RECORD:name}').replaceAll('\n','<br>');
  const [r,g,b]=[1,3,5].map(i=>parseInt(d.color.slice(i,i+2),16));
  const ink=(r*299+g*587+b*114)>145000?'#101828':'#ffffff';
  const data=!preview?' data-vertex-design="'+encodeURIComponent(JSON.stringify({company:d.company,color:d.color,contact:d.contact,signature:d.signature,logo:d.logo,[key]:row}))+'"':'';
  return {subject:row.subject.replaceAll('{firma}',()=>brand),
    body:'<!-- vertex-account-mail:on --><div'+data+' style="font:16px/1.6 Arial,sans-serif;background:#f1f5f9;padding:18px;color:#17233c;overflow-wrap:anywhere">'+
      '<div style="max-width:520px;margin:auto;background:white;border-radius:12px;padding:24px;border-top:5px solid '+d.color+'">'+
      (d.logo?'<img data-vertex-logo="1" src="'+escape(d.logo)+'" alt="" style="max-width:160px;max-height:64px">':'')+
      '<p><b>'+escape(brand)+'</b></p><h2 style="line-height:1.25">'+html(row.title)+'</h2><p>'+html(row.body)+'</p>'+
      '<p style="margin:26px 0"><a style="text-decoration:none;font-weight:bold;display:inline-block;color:'+ink+';background:'+d.color+';padding:12px 18px;border-radius:8px"'+
      (preview?'':' href="'+escape(url)+'/confirmare-cont#'+actions[key]+'={TOKEN}"')+'>'+html(row.button)+'</a></p>'+
      '<p>'+html(d.signature)+'</p><p style="font-size:14px">'+html(d.contact)+'</p>'+
      '<p style="border-top:1px solid #e2e8f0;padding-top:14px;color:#475569;font-size:13px">Linkul este temporar. Dacă nu ai solicitat această operațiune, ignoră mesajul și nu distribui linkul.</p></div></div>'};
}
export function templates(url:string,brand:string,d:Design){
  return Object.fromEntries(kinds.map(key=>[key,renderMail(d,key,brand,url)]));
}
