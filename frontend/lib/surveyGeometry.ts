import type {SurveyDrawing,SurveyPoint} from './surveys';
export type SurveyAnchor={kind:'point'|'shape'|'line';id:string;anchor?:'tl'|'tr'|'br'|'bl'|'top'|'right'|'bottom'|'left'|'center'|'mid'};
export type SurveySnap={x:number;y:number;reference:SurveyAnchor;kind:'vertex'|'midpoint'|'center';source:string};
export function surveyAnchorPoint(drawing:SurveyDrawing,reference:SurveyAnchor):{x:number;y:number}|null{
  if(reference.kind==='point'){const used=drawing.lines.some(l=>l.a===reference.id||l.b===reference.id);return used?drawing.points.find(p=>p.id===reference.id)||null:null;}
  if(reference.kind==='line'){const line=drawing.lines.find(l=>l.id===reference.id),a=line&&drawing.points.find(p=>p.id===line.a),b=line&&drawing.points.find(p=>p.id===line.b);return a&&b&&reference.anchor==='mid'?{x:(a.x+b.x)/2,y:(a.y+b.y)/2}:null;}
  const shape=drawing.shapes?.find(s=>s.id===reference.id);if(!shape)return null;
  const positions={tl:[0,0],tr:[1,0],br:[1,1],bl:[0,1],top:[.5,0],right:[1,.5],bottom:[.5,1],left:[0,.5],center:[.5,.5]};
  const ratio=positions[reference.anchor as keyof typeof positions];if(!ratio)return null;
  if(shape.kind==='ellipse'&&['tl','tr','br','bl'].includes(reference.anchor!))return null;
  return{x:shape.x+shape.width*ratio[0],y:shape.y+shape.height*ratio[1]};
}
export function validateSurveyAnchor(raw:unknown,drawing:SurveyDrawing):SurveyAnchor|undefined{
  if(raw===undefined)return;const value=raw as SurveyAnchor;if(!value||!['point','shape','line'].includes(value.kind)||typeof value.id!=='string'||value.id.length>32)throw Error('Referință de cotă invalidă.');
  const reference:SurveyAnchor={kind:value.kind,id:value.id,...(value.anchor?{anchor:value.anchor}:{})};if(!surveyAnchorPoint(drawing,reference))throw Error('Punctul de care este legată cota nu mai există.');return reference;
}
export function syncSurveyAnchors(drawing:SurveyDrawing,detachMissing=false):SurveyDrawing{
  const updates=new Map<string,{x:number;y:number}>();const dimensions=drawing.dimensions.map(d=>{const next={...d};for(const side of ['a','b'] as const){const key=side==='a'?'aRef':'bRef',ref=d[key];if(!ref)continue;const point=surveyAnchorPoint(drawing,ref);if(point)updates.set(d[side],{x:point.x,y:point.y});else if(detachMissing)delete next[key];}return next;});
  if(!updates.size&&!detachMissing)return drawing;
  return{...drawing,dimensions,points:drawing.points.map(p=>updates.has(p.id)?{...p,...updates.get(p.id)!}:p)};
}
export function surveySnapCandidates(drawing:SurveyDrawing){
  const result:SurveySnap[]=[],used=new Set(drawing.lines.flatMap(l=>[l.a,l.b]));
  for(const p of drawing.points.filter(p=>used.has(p.id)))result.push({x:p.x,y:p.y,reference:{kind:'point',id:p.id},kind:'vertex',source:`point:${p.id}`});
  for(const l of drawing.lines){const ref:SurveyAnchor={kind:'line',id:l.id,anchor:'mid'},p=surveyAnchorPoint(drawing,ref);if(p)result.push({...p,reference:ref,kind:'midpoint',source:`line:${l.id}`});}
  for(const s of drawing.shapes||[]){const names:SurveyAnchor['anchor'][]=s.kind==='ellipse'?['top','right','bottom','left','center']:['tl','tr','br','bl','top','right','bottom','left','center'];for(const anchor of names){const ref:SurveyAnchor={kind:'shape',id:s.id,anchor},p=surveyAnchorPoint(drawing,ref);if(p)result.push({...p,reference:ref,kind:anchor==='center'?'center':['tl','tr','br','bl'].includes(anchor!)?'vertex':'midpoint',source:`shape:${s.id}`});}}
  return result;
}
/** Tolerance is expressed in canvas units; the caller derives it from screen pixels and zoom. */
export function findSurveySnap(drawing:SurveyDrawing,p:{x:number;y:number},tolerance:number,excluded:string[]=[]):SurveySnap|null{
  let best:SurveySnap|null=null,distance=tolerance;
  for(const candidate of surveySnapCandidates(drawing)){if(excluded.includes(candidate.source))continue;if(candidate.reference.kind==='line'){const line=drawing.lines.find(l=>l.id===candidate.reference.id)!;if(excluded.includes(`point:${line.a}`)||excluded.includes(`point:${line.b}`))continue;}const delta=Math.hypot(candidate.x-p.x,candidate.y-p.y);if(delta<distance||delta===distance&&candidate.kind==='vertex'&&(best?.kind!=='vertex'||candidate.reference.kind==='point'&&best.reference.kind!=='point')){best=candidate;distance=delta;}}
  return best;
}
export function remapSurveyAnchor(reference:SurveyAnchor|undefined,points:Map<string,string>,shapes:Map<string,string>,lines:Map<string,string>):SurveyAnchor|undefined{
  if(!reference)return;const id=(reference.kind==='point'?points:reference.kind==='shape'?shapes:lines).get(reference.id);return id?{...reference,id}:undefined;
}
export function addNamedSurveyDimension(drawing:SurveyDrawing,a:{x:number;y:number;reference?:SurveyAnchor},b:{x:number;y:number;reference?:SurveyAnchor},name:string,field=false){
  if(!name.trim()||name.trim().length>120||Math.hypot(a.x-b.x,a.y-b.y)<.01)throw Error('Alege două puncte diferite și o denumire de maximum 120 caractere.');
  const nextId=(prefix:string,ids:string[])=>{let i=1;while(ids.includes(`${prefix}${i}`))i++;return`${prefix}${i}`;};
  const aid=nextId('p',drawing.points.map(p=>p.id)),bid=nextId('p',[...drawing.points.map(p=>p.id),aid]),id=nextId('C',drawing.dimensions.map(d=>d.id));
  const points:SurveyPoint[]=[...drawing.points,{id:aid,x:a.x,y:a.y},{id:bid,x:b.x,y:b.y}];
  const axis=drawing.mode==='photo'?'distance':Math.abs(a.y-b.y)<.01?'horizontal':Math.abs(a.x-b.x)<.01?'vertical':'distance';
  return syncSurveyAnchors({...drawing,confirmed:false,points,dimensions:[...drawing.dimensions,{id,a:aid,b:bid,aRef:a.reference,bRef:b.reference,label:name.trim(),displayName:true,axis,value:null,required:true,origin:field?'field':'design'}]});
}
