import {isSurveyJob} from '../surveyJobs';
import type PocketBase from 'pocketbase';
import { createHash } from 'node:crypto';
import { quickProgressAccess, quickOptional } from './quickProgressAccess';
import { WorkflowIssueError } from './workflowIssuesService';
import { surveyFinalErrors, type SurveyItem, type SurveyProject } from '../surveys';
import { storeSurveyUpload,readSurveyPhoto,requireSurveyUpgrade,validateSurveyPhotos,surveyPhotoName } from './surveyPhotoStorage';
import {surveyViews,surveyPhotos,validateSurveyViews,validateSurveyAnswers} from '../surveyViews';
import {manualDrawing} from '../surveyManual';
import {isSurveyOrderTitle} from '../surveyOrderMode';
type Actor={id:string;client:PocketBase};
const id=(value:unknown):value is string=>typeof value==='string'&&/^[a-z0-9]{15}$/.test(value);
const hash=(value:string)=>createHash('sha256').update('surveys:'+value).digest('hex').slice(0,15);
const optional=async<T>(read:Promise<T>)=>{try{return await read;}catch(e){if(Number((e as {status?:number}).status)===404)return null;throw e;}};
const clean=(value:unknown,max:number)=>{if(typeof value!=='string'||value.trim().length>max)throw new WorkflowIssueError('Text invalid sau prea lung.');return value.trim();};
export class SurveysService{
  constructor(private admin:PocketBase,private fetcher:typeof fetch=fetch){}
  async access(actor:Actor,manage=false){const [rights,stored]=await Promise.all([quickProgressAccess(this.admin,actor.id,manage),quickOptional(this.admin,hash('access'))]);const userIds:string[]=Array.isArray(stored?.cursor?.userIds)?stored.cursor.userIds:[];return{allowed:rights.canManage||userIds.includes(actor.id),canManage:rights.canManage,revision:Number(stored?.revision||0),...(manage&&rights.canManage?{userIds,users:rights.users?.map(user=>({id:user.id,name:user.name}))}:{})};}
  async saveAccess(actor:Actor,input:Record<string,unknown>){const before=await this.access(actor,true);if(!before.canManage)throw new WorkflowIssueError('Ai nevoie de drept de administrare.',403);if(input.revision!==before.revision)throw new WorkflowIssueError('Accesul s-a schimbat. Reîncarcă.',409);if(!Array.isArray(input.userIds)||input.userIds.length>80||input.userIds.some(value=>!id(value)||!before.users?.some(user=>user.id===value)))throw new WorkflowIssueError('Selectează maximum 80 de utilizatori valizi.');const batch=this.admin.createBatch();this.guard(batch,'access',before.revision);batch.collection('workflow_issue_commits').upsert({id:hash('access'),kind:'revision',issue_key:'surveys',fingerprint:'surveys:access',revision:before.revision+1,cursor:{userIds:[...new Set(input.userIds)],actor:actor.id}});try{await batch.send();}catch(e){if((await this.access(actor)).revision!==before.revision)throw new WorkflowIssueError('Un coleg a modificat accesul. Reîncarcă.',409);throw e;}return this.access(actor,true);}
  private guard(batch:ReturnType<PocketBase['createBatch']>,key:string,revision:number){batch.collection('workflow_issue_commits').create({id:hash(`guard:${key}:${revision}`),kind:'revision',issue_key:key,fingerprint:'surveys:guard',revision});}
  private async allowed(actor:Actor){if(!(await this.access(actor)).allowed)throw new WorkflowIssueError('Nu ai acces la modul Releveu. Solicită acces în Administrare → Utilizatori → Relevee.',403);}
  private async schema(){for(const name of ['site_surveys','site_survey_items']){const schema=await optional(this.admin.collections.getOne(name));const expected=name==='site_surveys'?{owner:'text',title:'text',client:'text',at:'text'}:{project:'text',actor:'text',state:'select',revision:'number',data:'json',photo:'file',at:'text'};if(!schema||Object.entries(expected).some(([name,type])=>!schema.fields?.some(field=>field.name===name&&field.type===type)))throw new WorkflowIssueError('Importă pocketbase/surveys/collections.json cu Merge with the existing collections. Colecțiile releveelor lipsesc sau sunt incomplete.',503);if(['listRule','viewRule','createRule','updateRule','deleteRule'].some(rule=>schema[rule]!==null)||name==='site_survey_items'&&!schema.fields.find(field=>field.name==='photo')?.protected)throw new WorkflowIssueError('Colecțiile releveelor trebuie să aibă regulile Locked, iar fotografia Protected.',503);}}
  async projects(actor:Actor,page:number,order?:string){await this.allowed(actor);await this.schema();if(order&&!id(order))throw new WorkflowIssueError('Comandă invalidă.');const result=await this.admin.collection('site_surveys').getList<SurveyProject>(page,30,{filter:order?this.admin.filter('order={:order} && id !~ "rv2"',{order}):'id !~ "rv2"',sort:'-at,-id',skipTotal:true,requestKey:null});return{items:result.items,hasMore:result.items.length===30};}
  async createProject(actor:Actor,input:Record<string,unknown>){await this.allowed(actor);await this.schema();if(!id(input.requestId))throw new WorkflowIssueError('Identificator invalid.');const title=clean(input.title,150),client=clean(input.client||'',150);if(!title)throw new WorkflowIssueError('Completează numele releveului.');const recordId=hash(`project:${actor.id}:${input.requestId}`),previous=await optional(this.admin.collection('site_surveys').getOne<SurveyProject>(recordId));if(previous){if(previous.owner!==actor.id||previous.title!==title||previous.client!==client)throw new WorkflowIssueError('Identificator deja folosit.',409);return previous;}return this.admin.collection('site_surveys').create<SurveyProject>({id:recordId,owner:actor.id,title,client,at:new Date().toISOString()},{requestKey:null});}
  async items(actor:Actor,project:string,page:number){if(isSurveyJob(project))throw new WorkflowIssueError('Folosește noua interfață a releveului.',410);await this.allowed(actor);await this.schema();if(!id(project))throw new WorkflowIssueError('Releveu invalid.');const survey=await this.admin.collection('site_surveys').getOne<SurveyProject>(project,{requestKey:null});const result=await this.admin.collection('site_survey_items').getList<SurveyItem>(page,20,{filter:this.admin.filter('project={:project}',{project}),sort:'at,id',skipTotal:true,requestKey:null});return{survey,items:result.items,hasMore:result.items.length===20};}
  async upload(actor:Actor,project:string,prompt:string,requestId:string,photo:File|File[]){
    await this.allowed(actor);await this.schema();if(!id(project)||!id(requestId))throw new WorkflowIssueError('Releveu sau cerere invalida.');prompt=clean(prompt,2000);if(!prompt)throw new WorkflowIssueError('Descrie elementul si perspectiva.');
    const item=await storeSurveyUpload(this.admin,actor.id,project,prompt,requestId,Array.isArray(photo)?photo:[photo]);
    if(!item.data.drawing){const drawing=manualDrawing(prompt.slice(0,150),'photo');drawing.shapes=[{id:'s1',kind:'image',photoIndex:0,x:0,y:0,width:1000,height:1000,stroke:'#000000',fill:'none',strokeWidth:1,locked:true}];return this.admin.collection('site_survey_items').update<SurveyItem>(item.id,{state:'draft',data:{...item.data,drawing,views:[{id:'v1',kind:'detail',photoIndices:[0],drawing}]}});}
    return item;
  }
  private photoBytes(item:SurveyItem,index=0){return readSurveyPhoto(this.admin,this.fetcher,item,index);}
  async image(actor:Actor,itemId:string,index=0){await this.allowed(actor);if(!id(itemId))throw new WorkflowIssueError('Element invalid.');const item=await this.admin.collection('site_survey_items').getOne<SurveyItem>(itemId);if(isSurveyJob(item.project))throw new WorkflowIssueError('Folosește noua interfață a releveului.',410);const photo=await this.photoBytes(item,index);return new Response(photo.bytes,{headers:{'Content-Type':photo.mime,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});}
  async save(actor:Actor,input:Record<string,unknown>){
    await this.allowed(actor);await this.schema();if(!id(input.id)||!['draft','final'].includes(String(input.state)))throw new WorkflowIssueError('Element invalid.');
    const item=await this.admin.collection('site_survey_items').getOne<SurveyItem>(input.id);if(item.revision!==input.revision)throw new WorkflowIssueError('Analiza este in curs sau un coleg a modificat elementul. Reincarca.',409);
    let views,answers;try{const old=surveyViews(item.data);const value=input.views!==undefined?input.views:[{...(old[0]||{id:'v1',kind:'elevation',photoIndices:[0]}),drawing:input.drawing},...old.slice(1)];views=validateSurveyViews(value,surveyPhotos(item).length);answers=validateSurveyAnswers(input.answers??item.data.answers,item.data.questions||[]);}catch(e){throw new WorkflowIssueError((e as Error).message);}
    if(input.state==='final'){
      if(!views.length)throw new WorkflowIssueError('Adauga cel putin o schita inainte de finalizare.');
      const errors=views.flatMap(view=>surveyFinalErrors(view.drawing).map(error=>`${view.drawing.title}: ${error}`));if(errors.length)throw new WorkflowIssueError(errors.join(' '));
    }
    const batch=this.admin.createBatch();this.guard(batch,item.id,item.revision);batch.collection('site_survey_items').update(item.id,{revision:item.revision+1,state:input.state,data:{...item.data,drawing:views[0]?.drawing,views,answers,followUp:clean(input.instructions??item.data.followUp??'',2000)}});
    try{await batch.send();}catch(e){if((await this.admin.collection('site_survey_items').getOne(item.id)).revision!==item.revision)throw new WorkflowIssueError('Un coleg a salvat inaintea ta. Valorile tale sunt pastrate in formular.',409);throw e;}
    return this.admin.collection('site_survey_items').getOne<SurveyItem>(item.id,{requestKey:null});
  }
  async manualPage(actor:Actor,input:Record<string,unknown>){
    await this.allowed(actor);await this.schema();if(!id(input.project)||!id(input.requestId))throw new WorkflowIssueError('Releveu invalid.');
    const schema=await this.admin.collections.getOne('site_survey_items');if(schema.fields.find(field=>field.name==='photo')?.required)throw new WorkflowIssueError('Importă pocketbase/surveys/upgrade-manual.json cu Merge, fără ștergeri, pentru pagini fără fotografie.',503);
    await this.admin.collection('site_surveys').getOne(input.project,{fields:'id'});const recordId=hash(`manual:${actor.id}:${input.requestId}`),previous=await optional(this.admin.collection('site_survey_items').getOne<SurveyItem>(recordId));
    if(previous){if(previous.project!==input.project||previous.actor!==actor.id)throw new WorkflowIssueError('Cerere deja folosită.',409);return previous;}
    const title=clean(input.title||'Schiță pregătită',150),drawing=manualDrawing(title);
    try{return await this.admin.collection('site_survey_items').create<SurveyItem>({id:recordId,project:input.project,actor:actor.id,state:'draft',revision:1,at:new Date().toISOString(),data:{prompt:title,drawing,views:[{id:'v1',kind:'elevation',photoIndices:[],drawing}]}});}catch(e){const previous=await optional(this.admin.collection('site_survey_items').getOne<SurveyItem>(recordId));if(previous)return previous;throw e;}
  }
  async linkOrder(actor:Actor,input:Record<string,unknown>){
    await this.allowed(actor);if(!id(input.project)||!id(input.order))throw new WorkflowIssueError('Selectează o comandă validă.');
    const schema=await this.admin.collections.getOne('site_surveys');if(!schema.fields.some(field=>field.name==='order'))throw new WorkflowIssueError('Importă pocketbase/surveys/upgrade-manual.json cu Merge, fără ștergeri.',503);
    await actor.client.collection('comenzi').getOne(input.order,{fields:'id'});
    if(input.surveyOrder===true)await this.markOrderMode(actor,input.order);
    return this.admin.collection('site_surveys').update<SurveyProject>(input.project,{order:input.order});
  }
  async orderMode(actor:Actor,order:unknown){
    if(!id(order))throw new WorkflowIssueError('Comandă invalidă.');const record=await actor.client.collection('comenzi').getOne(order,{fields:'id,titlu'}),stored=await optional(this.admin.collection('workflow_issue_commits').getOne(hash(`order-mode:${order}`)));
    return{survey:isSurveyOrderTitle(record.titlu)||stored?.cursor?.survey===true};
  }
  async markOrderMode(actor:Actor,order:unknown){
    await this.allowed(actor);if(!id(order))throw new WorkflowIssueError('Comandă invalidă.');await actor.client.collection('comenzi').getOne(order,{fields:'id'});
    const marker=hash(`order-mode:${order}`),old=await optional(this.admin.collection('workflow_issue_commits').getOne(marker));if(old?.cursor?.survey===true)return{survey:true};const batch=this.admin.createBatch();batch.collection('workflow_issue_commits').upsert({id:marker,kind:'revision',issue_key:order,fingerprint:'surveys:order-mode',revision:1,cursor:{survey:true}});await batch.send();return{survey:true};
  }
  async removePage(actor:Actor,input:Record<string,unknown>){
    await this.allowed(actor);if(!id(input.id)||!Number.isInteger(input.revision))throw new WorkflowIssueError('Pagină invalidă.');const item=await optional(this.admin.collection('site_survey_items').getOne<SurveyItem>(input.id));if(!item)return{removed:true};if(item.revision!==input.revision)throw new WorkflowIssueError('Pagina a fost modificată de un coleg. Reîncarcă înainte de ștergere.',409);
    const batch=this.admin.createBatch();this.guard(batch,item.id,item.revision);batch.collection('site_survey_items').delete(item.id);
    try{await batch.send();}catch(e){const current=await optional(this.admin.collection('site_survey_items').getOne<SurveyItem>(item.id));if(!current)return{removed:true};if(current.revision!==item.revision)throw new WorkflowIssueError('Pagina a fost modificată de un coleg; nu a fost ștearsă.',409);throw e;}return{removed:true};
  }
  async updatePhotos(actor:Actor,itemId:string,revision:number,files:File[],replace?:number){
    await this.allowed(actor);await this.schema();await requireSurveyUpgrade(this.admin);if(!id(itemId)||!Number.isInteger(revision))throw new WorkflowIssueError('Element invalid.');await validateSurveyPhotos(files);
    const item=await this.admin.collection('site_survey_items').getOne<SurveyItem>(itemId);if(item.revision!==revision)throw new WorkflowIssueError('Elementul s-a schimbat sau analiza este in curs. Reincarca.',409);
    const current=surveyPhotos(item);if(replace!==undefined&&(!Number.isInteger(replace)||replace<0||replace>=current.length||files.length!==1))throw new WorkflowIssueError('Selecteaza o singura fotografie pentru inlocuire.');
    if(replace===undefined&&current.length+files.length>3)throw new WorkflowIssueError('Sunt permise maximum trei fotografii; inlocuieste una existenta.');
    const entries:(string|File)[]=replace===undefined?[...current,...files]:current.map((name,index)=>index===replace?files[0]:name);
    const views=surveyViews(item.data).map(view=>({...view,drawing:{...view.drawing,confirmed:false}})),form=new FormData();
    form.set('revision',String(revision+1));form.set('state','draft');form.set('data',JSON.stringify({...item.data,views,drawing:views[0]?.drawing}));
    entries.forEach((value,index)=>{if(typeof value==='string')form.append(index?'photos':'photo',value);else form.append(index?'photos':'photo',value,surveyPhotoName(value,index));});
    const batch=this.admin.createBatch();this.guard(batch,item.id,item.revision);batch.collection('site_survey_items').update(item.id,form);
    try{await batch.send();}catch(e){if((await this.admin.collection('site_survey_items').getOne(item.id)).revision!==item.revision)throw new WorkflowIssueError('Fotografiile au fost modificate de un coleg. Reincarca.',409);throw e;}
    return this.admin.collection('site_survey_items').getOne<SurveyItem>(item.id);
  }
}
