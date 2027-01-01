export const SURVEY_JOB_PREFIX = 'rv2';
export const isSurveyJob = (id: unknown) => typeof id === 'string' && /^rv2[a-f0-9]{12}$/.test(id);
export type SurveyJobDraft = { clientId: string; title: string; agentId: string; priority: string; deadlineType: 'fix'|'tbd'|'interval'; deadline: string; deadlineEnd: string; machines: string[]; people: string[]; details: string; parentOrder: string; address?: string };
export type SurveyJob = { montaj?: string } & SurveyJobDraft & { id: string; client: string; owner: string; revision: number; at: string; agentName?: string; parentTitle?: string };
export type PhotoDimensionPlacement = {rail?:{x:number;y:number};label?:{x:number;y:number}};
export type PhotoDimension = { id: string; letter: string; name: string; value: number; /** Trasă în modul ruletă: poate rămâne fără denumire, iar valoarea 0 înseamnă nemăsurată. */ quick?:true; notes?:string; placement?:PhotoDimensionPlacement; a: { x: number; y: number }; b: { x: number; y: number } };
export type SurveyJobPhoto = { id: string; project: string; revision: number; photo: string; at: string; data: { version: 2; dimensions: PhotoDimension[]; surfaces?: import('./surveyPhotoSurfaces').PhotoSurface[]; callouts?: import('./surveyPhotoCallouts').PhotoCallout[]; details?: import('./surveyPhotoDetails').SurveyPhotoDetail[]; view?:import('./surveyPhotoGestures').PhotoView;detailParent?:string; title?: string; signature?: string; kind?: 'photo' } };
export function validatePhotoTitle(value:unknown):string {if(typeof value!=='string'||value.length>150)throw Error('Titlul fotografiei poate avea maximum 150 de caractere.');return value.trim();}
export const blankSurveyJob = (): SurveyJobDraft => ({ clientId:'',title:'',agentId:'',priority:'standard',deadlineType:'tbd',deadline:'',deadlineEnd:'',machines:[],people:[],details:'',parentOrder:'',address:'' });
const object = (v: unknown): Record<string,unknown> => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string,unknown> : {};
export const surveyLetter = (index: number): string => index < 26 ? String.fromCharCode(65+index) : surveyLetter(Math.floor(index/26)-1)+String.fromCharCode(65+index%26);
export const dimensionName=(d:PhotoDimension)=>d.name||`Cota ${d.letter}`;
export const dimensionValue=(d:PhotoDimension)=>d.value>0?`${d.value} mm`:'—';
export function validatePhotoDimensions(value: unknown): PhotoDimension[] {
  if (!Array.isArray(value) || value.length > 100) throw Error('Maximum 100 de cote pe fotografie.');
  const seen=new Set<string>();
  return value.map((raw,index) => {
    const row=object(raw), a=object(row.a), b=object(row.b);
    if(typeof row.id!=='string'||!/^[a-zA-Z0-9_-]{1,32}$/.test(row.id)||seen.has(row.id))throw Error('Identificator de cotă invalid.'); seen.add(row.id);
    const quick=row.quick===true;
    if(typeof row.name!=='string'||!quick&&!row.name.trim()||row.name.length>120||typeof row.value!=='number'||!Number.isFinite(row.value)||row.value<0||!quick&&!row.value||row.value>10000000)throw Error('Completează denumirea și o cotă pozitivă în milimetri.');
    for(const p of [a,b])if(typeof p.x!=='number'||typeof p.y!=='number'||!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<0||p.x>1||p.y<0||p.y>1)throw Error('Punctele trebuie să fie pe fotografie.');
    if(Math.hypot(Number(a.x)-Number(b.x),Number(a.y)-Number(b.y))<.002)throw Error('Alege două puncte diferite.');
    if(row.notes!==undefined&&(typeof row.notes!=='string'||row.notes.length>1000))throw Error('Observațiile cotei pot avea maximum 1000 de caractere.');
    const notes=typeof row.notes==='string'?row.notes.trim():'';
    let placement:PhotoDimensionPlacement|undefined;
    if(row.placement!==undefined){
      if(!row.placement||typeof row.placement!=='object'||Array.isArray(row.placement))throw Error('Poziționarea cotei este invalidă.');
      placement={};
      for(const key of ['rail','label'] as const){
        const raw=object(row.placement)[key];if(raw===undefined)continue;
        const p=object(raw);
        if(typeof p.x!=='number'||typeof p.y!=='number'||!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<0||p.x>1||p.y<0||p.y>1)throw Error('Poziționarea cotei trebuie să rămână pe fotografie.');
        placement[key]={x:p.x,y:p.y};
      }
    }
    return {id:row.id,letter:surveyLetter(index),name:row.name.trim(),value:row.value,...(quick?{quick:true as const}:{}),...(notes?{notes}:{}),...(placement&&Object.keys(placement).length?{placement}:{}),a:{x:Number(a.x),y:Number(a.y)},b:{x:Number(b.x),y:Number(b.y)}};
  });
}
export function validateSurveyJob(value:unknown):SurveyJobDraft {
  const raw=object(value),text=(key:string,max:number)=>{const v=raw[key]??'';if(typeof v!=='string'||v.length>max)throw Error(`Câmp invalid: ${key}.`);return v.trim();};
  const list=(key:string)=>{const v=raw[key];if(!Array.isArray(v)||v.length>80||v.some(x=>typeof x!=='string'||x.length>150))throw Error('Selectează maximum 80 de etichete.');return [...new Set(v as string[])];};
  const data={clientId:text('clientId',15),title:text('title',150),agentId:text('agentId',15),priority:text('priority',80),deadlineType:text('deadlineType',10) as SurveyJobDraft['deadlineType'],deadline:text('deadline',10),deadlineEnd:text('deadlineEnd',10),machines:list('machines'),people:list('people'),details:text('details',12000),parentOrder:text('parentOrder',15),address:text('address',1000)};
  if(!/^[a-z0-9]{15}$/.test(data.clientId)||!/^[a-z0-9]{15}$/.test(data.agentId)||!data.title||!data.priority||!['fix','tbd','interval'].includes(data.deadlineType))throw Error('Completează clientul, denumirea, agentul și prioritatea.');
  const date=(v:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&new Date(v+'T12:00:00Z').toISOString().slice(0,10)===v;
  if(data.deadlineType!=='tbd'&&!date(data.deadline)||data.deadlineType==='interval'&&(!date(data.deadlineEnd)||data.deadlineEnd<data.deadline))throw Error('Completează un termen sau un interval valid.');
  if(data.parentOrder&&!/^[a-z0-9]{15}$/.test(data.parentOrder))throw Error('Comanda mamă este invalidă.');
  return data;
}
export const surveyDeadline = (job: SurveyJobDraft) => {const date=(v:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v)?v.split('-').reverse().join('.'):v;return job.deadlineType==='tbd'?'TBD':job.deadlineType==='interval'?`${date(job.deadline)} – ${date(job.deadlineEnd)}`:date(job.deadline);};
