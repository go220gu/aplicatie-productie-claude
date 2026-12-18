import type PocketBase from 'pocketbase';
import {createHash} from 'node:crypto';
import {WorkflowIssueError} from './workflowIssuesService';
import {surveyPhotos} from '../surveyViews';
import type {SurveyItem} from '../surveys';
export const surveyStorageId=(value:string)=>createHash('sha256').update('surveys:'+value).digest('hex').slice(0,15);
export async function requireSurveyUpgrade(admin:PocketBase){
  const schema=await admin.collections.getOne('site_survey_items');
  if(!schema.fields.some(field=>field.name==='photos'&&field.type==='file'&&field.protected&&field.maxSelect>=2)||!schema.fields.some(field=>field.name==='data'&&field.type==='json'&&field.maxSize>=1048576))throw new WorkflowIssueError('Pentru fotografii multiple și schițe pe taburi, importă pocketbase/surveys/upgrade-manual.json cu Merge with the existing collections, fără ștergeri.',503);
}
export async function validateSurveyPhotos(files:File[]){
  if(!files.length||files.length>3)throw new WorkflowIssueError('Alege între una și trei fotografii.');
  const bytes:Uint8Array[]=[];
  for(const file of files){
    if(!file.size||file.size>550000||!['image/jpeg','image/png','image/webp'].includes(file.type))throw new WorkflowIssueError('Folosește fotografii JPEG, PNG sau WebP comprimate la maximum 550 KB fiecare.');
    const data=new Uint8Array(await file.arrayBuffer());const valid=file.type==='image/jpeg'?data[0]===255&&data[1]===216&&data[2]===255:file.type==='image/png'?[137,80,78,71,13,10,26,10].every((v,i)=>data[i]===v):String.fromCharCode(...data.slice(0,4))==='RIFF'&&String.fromCharCode(...data.slice(8,12))==='WEBP';if(!valid)throw new WorkflowIssueError('Una dintre fotografii este invalidă.');bytes.push(data);
  }
  return bytes;
}
export const surveyPhotoName=(file:File,index:number)=>`foto-${index+1}.${file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg'}`;
export async function storeSurveyUpload(admin:PocketBase,actorId:string,project:string,prompt:string,requestId:string,files:File[]){
  const bytes=await validateSurveyPhotos(files);if(files.length>1)await requireSurveyUpgrade(admin);
  await admin.collection('site_surveys').getOne(project,{fields:'id',requestKey:null});
  const digest=createHash('sha256').update(project).update(prompt);for(let i=0;i<bytes.length;i++)digest.update(String(bytes[i].length)).update(files[i].type).update(bytes[i]);
  const signature=digest.digest('hex'),recordId=surveyStorageId(`item:${actorId}:${requestId}`);
  const legacySignature=files.length===1?createHash('sha256').update(project).update(prompt).update(bytes[0]).digest('hex'):'';
  const replay=async()=>{try{const old=await admin.collection('site_survey_items').getOne<SurveyItem>(recordId);const saved=(old.data as unknown as {signature:string}).signature;if((saved!==signature&&(!legacySignature||saved!==legacySignature))||old.actor!==actorId)throw new WorkflowIssueError('Cererea a fost deja folosită cu alt conținut.',409);return old;}catch(e){if(Number((e as {status?:number}).status)===404)return null;throw e;}};
  const old=await replay();if(old)return old;
  const form=new FormData();for(const[key,value]of Object.entries({id:recordId,project,actor:actorId,state:'uploaded',revision:1,at:new Date().toISOString(),data:JSON.stringify({prompt,signature})}))form.set(key,String(value));
  files.forEach((file,index)=>form.append(index?'photos':'photo',file,surveyPhotoName(file,index)));
  try{return await admin.collection('site_survey_items').create<SurveyItem>(form,{requestKey:null});}catch(e){const previous=await replay();if(previous)return previous;throw e;}
}
export async function readSurveyPhoto(admin:PocketBase,fetcher:typeof fetch,item:SurveyItem,index=0){
  const filename=surveyPhotos(item)[index];if(!Number.isInteger(index)||!filename)throw new WorkflowIssueError('Fotografia nu există.',404);
  const token=await admin.files.getToken(),response=await fetcher(admin.files.getURL(item,filename,{token}),{cache:'no-store',signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw new WorkflowIssueError('Fotografia nu poate fi încărcată.',503);
  return{bytes:await response.arrayBuffer(),mime:response.headers.get('content-type')||'image/jpeg'};
}
