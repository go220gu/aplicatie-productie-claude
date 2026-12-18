import type {SurveyJobPhoto} from './surveyJobs';
import {validatePhotoCallouts,type CalloutPoint} from './surveyPhotoCallouts';
export type SurveyDetailCrop={x:number;y:number;w:number;h:number;shape:'circle'|'rounded'};
export type SurveyPhotoDetail={id:string;photoId:string;points:CalloutPoint[];crop:SurveyDetailCrop};
export function validateDetailCrop(value:unknown):SurveyDetailCrop{
  const c=value as SurveyDetailCrop;if(!c||!['circle','rounded'].includes(c.shape)||![c.x,c.y,c.w,c.h].every(Number.isFinite)||c.x<0||c.y<0||c.w<.02||c.h<.02||c.x+c.w>1.000001||c.y+c.h>1.000001)throw Error('Încadrarea detaliului trebuie să rămână în fotografie.');
  return{x:c.x,y:c.y,w:c.w,h:c.h,shape:c.shape};
}
export function validatePhotoDetails(value:unknown,reserved:string[]=[]):SurveyPhotoDetail[]{
  if(value===undefined)return[];if(!Array.isArray(value)||value.length>20)throw Error('Maximum 20 de detalii pe fotografie.');const seen=new Set(reserved),photos=new Set<string>();
  return value.map(raw=>{const points=validatePhotoCallouts([{id:raw?.id,text:'Detaliu',points:raw?.points}],[...seen])[0].points;if(typeof raw.photoId!=='string'||!/^[a-z0-9]{15}$/.test(raw.photoId)||photos.has(raw.photoId))throw Error('Fotografia de detaliu este invalidă sau repetată.');seen.add(raw.id);photos.add(raw.photoId);return{id:raw.id,photoId:raw.photoId,points,crop:validateDetailCrop(raw.crop)};});
}
export function cropIntersects(crop:SurveyDetailCrop,points:CalloutPoint[]){
  if(!points.length)return true;
  const inside=(p:CalloutPoint)=>crop.shape==='circle'?((p.x-crop.x-crop.w/2)/(crop.w/2))**2+((p.y-crop.y-crop.h/2)/(crop.h/2))**2<=1:p.x>=crop.x&&p.x<=crop.x+crop.w&&p.y>=crop.y&&p.y<=crop.y+crop.h;
  if(points.some(inside))return true;
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i];
    if(crop.shape==='circle'){const ax=(a.x-crop.x-crop.w/2)/(crop.w/2),ay=(a.y-crop.y-crop.h/2)/(crop.h/2),dx=(b.x-a.x)/(crop.w/2),dy=(b.y-a.y)/(crop.h/2),t=Math.max(0,Math.min(1,-(ax*dx+ay*dy)/(dx*dx+dy*dy||1)));if((ax+t*dx)**2+(ay+t*dy)**2<=1)return true;}
    else{let low=0,high=1;const dx=b.x-a.x,dy=b.y-a.y,p=[-dx,dx,-dy,dy],q=[a.x-crop.x,crop.x+crop.w-a.x,a.y-crop.y,crop.y+crop.h-a.y];for(let n=0;n<4;n++){if(!p[n]){if(q[n]<0){low=2;break;}}else{const t=q[n]/p[n];if(p[n]<0)low=Math.max(low,t);else high=Math.min(high,t);}}if(low<=high)return true;}
  }
  return false;
}
export function detailLegend(photo:SurveyJobPhoto,crop:SurveyDetailCrop){
  const coversCenter=(points:CalloutPoint[])=>{const x=crop.x+crop.w/2,y=crop.y+crop.h/2;let inside=false;for(let i=0,j=points.length-1;i<points.length;j=i++){const a=points[i],b=points[j];if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)inside=!inside;}return inside;};
  return{dimensions:photo.data.dimensions.filter(d=>cropIntersects(crop,[d.a,d.b])),surfaces:(photo.data.surfaces||[]).filter(s=>!s.polygon.length||cropIntersects(crop,[...s.polygon,s.polygon[0]])||coversCenter(s.polygon)),callouts:(photo.data.callouts||[]).filter(c=>cropIntersects(crop,c.points))};
}
