import { reconcileSurveyDimensions } from './surveyDimensions';
import {validateSurveyShapes,type SurveyShape} from './surveyManual';
import {syncSurveyAnchors,validateSurveyAnchor,type SurveyAnchor} from './surveyGeometry';
export type SurveyPoint = {id:string;x:number;y:number};
export type SurveyLine = {id:string;a:string;b:string;kind:'outline'|'opening'|'detail'};
export type SurveyDimension = {id:string;label:string;a:string;b:string;axis:'horizontal'|'vertical'|'distance';value:number|null;required:boolean;source?:'manual'|'calculated';calculatedFrom?:string[];origin?:'design'|'field';notes?:string;aRef?:SurveyAnchor;bRef?:SurveyAnchor;displayName?:boolean};
export type SurveyDrawing = {title:string;view:string;points:SurveyPoint[];lines:SurveyLine[];dimensions:SurveyDimension[];warnings:string[];confirmed:boolean;mode?:'sketch'|'photo';shapes?:SurveyShape[];notes?:string};
export type SurveyProject = {id:string;owner:string;title:string;client:string;at:string;order?:string};
export type SurveyItem = {id:string;project:string;actor:string;revision:number;state:'uploaded'|'analyzing'|'draft'|'final'|'failed';photo:string;photos?:string[];at:string;data:{prompt:string;live?:import('./surveyLive').SurveyLiveRecord;drawing?:SurveyDrawing;original?:SurveyDrawing;views?:import('./surveyViews').SurveyView[];previousViews?:import('./surveyViews').SurveyView[];questions?:import('./surveyViews').SurveyQuestion[];answers?:Record<string,string>;followUp?:string;clarifications?:string[];spatialNotes?:string[];error?:string;analysisAt?:string;usage?:import('./quickQuoteUsage').QuoteUsage[];analyses?:import('./surveyAnalysisCosts').SurveyAnalysisAttempt[]}};
const object=(value:unknown):Record<string,unknown>=>value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};
const key=(value:unknown):value is string=>typeof value==='string'&&/^[a-zA-Z0-9_-]{1,32}$/.test(value);
const text=(value:unknown,max:number)=>{if(typeof value!=='string'||value.length>max)throw Error('Text invalid în schiță.');return value;};
export function validateSurveyDrawing(value:unknown):SurveyDrawing{
  const raw=object(value);const points=raw.points,lines=raw.lines,dimensions=raw.dimensions;
  const manual=raw.mode==='sketch'||raw.mode==='photo',shapes=validateSurveyShapes(raw.shapes);
  if(!Array.isArray(points)||(!manual&&points.length<2)||points.length>240||!Array.isArray(lines)||(!manual&&!lines.length)||lines.length>100||!Array.isArray(dimensions)||dimensions.length>100)throw Error('Pagina poate conține maximum 240 de puncte, 100 de linii și 100 de cote.');
  const ids=new Set<string>();
  const p:SurveyPoint[]=points.map(value=>{const row=object(value);if(!key(row.id)||ids.has(row.id)||typeof row.x!=='number'||typeof row.y!=='number'||!Number.isFinite(row.x)||!Number.isFinite(row.y)||row.x<0||row.x>1000||row.y<0||row.y>1000)throw Error('Puncte invalide sau duplicate.');ids.add(row.id);return{id:row.id,x:row.x,y:row.y};});
  const edge=(row:Record<string,unknown>)=>{if(!key(row.id)||!key(row.a)||!key(row.b)||!ids.has(row.a)||!ids.has(row.b)||row.a===row.b)throw Error('O linie sau cotă are capete invalide.');};
  const lineIds=new Set<string>();const l:SurveyLine[]=lines.map(value=>{const row=object(value);edge(row);if(lineIds.has(String(row.id))||!['outline','opening','detail'].includes(String(row.kind)))throw Error('Linie invalidă.');lineIds.add(String(row.id));return{id:String(row.id),a:String(row.a),b:String(row.b),kind:row.kind as SurveyLine['kind']};});
  if(!manual&&!l.some(line=>{const a=p.find(point=>point.id===line.a)!,b=p.find(point=>point.id===line.b)!;return Math.hypot(a.x-b.x,a.y-b.y)>1;}))throw Error('Conturul nu conține nicio linie vizibilă.');
  const dimIds=new Set<string>();const d:SurveyDimension[]=dimensions.map(value=>{const row=object(value);edge(row);if(dimIds.has(String(row.id))||!['horizontal','vertical','distance'].includes(String(row.axis))||typeof row.required!=='boolean'||row.value!==null&&(typeof row.value!=='number'||!Number.isFinite(row.value)||row.value<=0||row.value>10000000))throw Error('Cotă invalidă. Folosește milimetri, valori pozitive sau câmp gol.');dimIds.add(String(row.id));return{id:String(row.id),a:String(row.a),b:String(row.b),label:text(row.label,120),axis:row.axis as SurveyDimension['axis'],value:row.value as number|null,required:row.required,...(row.source==='manual'||row.source==='calculated'?{source:row.source}:{}),...(Array.isArray(row.calculatedFrom)&&row.calculatedFrom.length<=60&&row.calculatedFrom.every(key)?{calculatedFrom:row.calculatedFrom as string[]}:{} )};});
  if(!Array.isArray(raw.warnings)||raw.warnings.length>12||typeof raw.confirmed!=='boolean')throw Error('Confirmă explicit geometria înainte de finalizare.');
  for(let i=0;i<d.length;i++){const original=object(dimensions[i]);if(original.notes!==undefined)d[i].notes=text(original.notes,600);if(original.origin==='design'||original.origin==='field')d[i].origin=original.origin;}
  const drawing:SurveyDrawing={title:text(raw.title,150),view:text(raw.view,150),points:p,lines:l,dimensions:d,warnings:raw.warnings.map(value=>text(value,400)),confirmed:raw.confirmed,...(manual?{mode:raw.mode as 'sketch'|'photo',shapes,notes:raw.notes===undefined?'':text(raw.notes,4000)}:{})};
  for(let i=0;i<d.length;i++){const original=object(dimensions[i]);if(original.displayName===true)d[i].displayName=true;for(const key of ['aRef','bRef'] as const){const reference=validateSurveyAnchor(original[key],drawing);if(reference)d[i][key]=reference;}}
  return syncSurveyAnchors(drawing);
}
/** Axis constraints preserve entered lengths; unknown positions retain the photograph's approximate layout. */
export function surveyLayout(input:SurveyDrawing){
  if(input.mode)return{points:input.points,warnings:input.mode==='photo'?[]:reconcileSurveyDimensions(input).warnings,calibrated:false};
  const resolved=reconcileSurveyDimensions(input),drawing=resolved.drawing;
  const warnings:string[]=[...resolved.warnings];let calibrated=0;
  const axis=(coordinate:'x'|'y',kind:'horizontal'|'vertical')=>{
    const dimensions=drawing.dimensions.filter(d=>d.axis===kind&&d.value!==null);
    const reference=dimensions.find(d=>Math.abs(drawing.points.find(p=>p.id===d.a)![coordinate]-drawing.points.find(p=>p.id===d.b)![coordinate])>0.01);
    const scale=reference?reference.value!/Math.abs(drawing.points.find(p=>p.id===reference.a)![coordinate]-drawing.points.find(p=>p.id===reference.b)![coordinate]):1;
    if(reference)calibrated++;
    const groups=new Map<string,SurveyPoint[]>();for(const point of drawing.points){const group=point[coordinate].toFixed(2);groups.set(group,[...(groups.get(group)||[]),point]);}
    const graph=new Map<string,{key:string;delta:number}[]>();
    for(const dimension of dimensions){const a=drawing.points.find(p=>p.id===dimension.a)![coordinate],b=drawing.points.find(p=>p.id===dimension.b)![coordinate];const ak=a.toFixed(2),bk=b.toFixed(2);if(ak===bk){warnings.push(`${dimension.id}: capetele coincid pe axa aleasă.`);continue;}const delta=Math.sign(b-a)*dimension.value!;graph.set(ak,[...(graph.get(ak)||[]),{key:bk,delta}]);graph.set(bk,[...(graph.get(bk)||[]),{key:ak,delta:-delta}]);}
    const positions=new Map<string,number>();
    for(const [key,points]of groups){if(positions.has(key))continue;positions.set(key,points[0][coordinate]*scale);const queue=[key];for(let i=0;i<queue.length;i++){const current=queue[i];for(const edge of graph.get(current)||[]){const expected=positions.get(current)!+edge.delta;if(positions.has(edge.key)){if(Math.abs(positions.get(edge.key)!-expected)>0.5)warnings.push(`Cote ${kind==='horizontal'?'orizontale':'verticale'} incompatibile: verifică valorile.`);}else{positions.set(edge.key,expected);queue.push(edge.key);}}}}
    return drawing.points.map(point=>positions.get(point[coordinate].toFixed(2))!);
  };
  const x=axis('x','horizontal'),y=axis('y','vertical');
  // Without references on both axes, do not mix physical mm with unitless coordinates.
  const source=calibrated===2?drawing.points.map((p,i)=>({...p,x:x[i],y:y[i]})):drawing.points;
  const minX=Math.min(...source.map(p=>p.x)),minY=Math.min(...source.map(p=>p.y));
  const scale=760/Math.max(1,Math.max(...source.map(p=>p.x))-minX,Math.max(...source.map(p=>p.y))-minY);
  return{points:source.map(p=>({...p,x:120+(p.x-minX)*scale,y:120+(p.y-minY)*scale})),warnings:[...new Set(warnings)],calibrated:calibrated===2};
}
export function surveyFinalErrors(input:SurveyDrawing){const drawing=reconcileSurveyDimensions(input).drawing;return[...(!drawing.confirmed?['Confirmă că ai verificat conturul și poziția elementelor.']:[]),...(!drawing.dimensions.some(d=>d.value!==null)?['Completează cel puțin o cotă măsurată înainte de finalizare.']:[]),...drawing.dimensions.filter(d=>d.required&&d.value===null).map(d=>`Completează ${d.id}: ${d.label}.`),...surveyLayout(drawing).warnings];}
