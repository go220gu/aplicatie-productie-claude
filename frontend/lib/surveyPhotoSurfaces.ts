import type {PhotoDimension} from './surveyJobs';

export type SurfacePoint={x:number;y:number};
export type SurfaceSource={kind:'dimensions';a:string;b:string}|{kind:'formula';a:string;b:string;operation:'add'|'subtract'};
export type PhotoSurface={id:string;label:string;name:string;source:SurfaceSource;showLegend:boolean;color:string;polygon:SurfacePoint[];area:number};
export const SURFACE_COLORS=['#f97316','#06b6d4','#a855f7','#22c55e','#eab308','#ec4899','#3b82f6'];
const id=(value:unknown):value is string=>typeof value==='string'&&/^[a-zA-Z0-9_-]{1,32}$/.test(value);
const object=(value:unknown):Record<string,unknown>=>value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};
const cross=(a:SurfacePoint,b:SurfacePoint,c:SurfacePoint)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
export function validateSurfacePolygon(value:unknown):SurfacePoint[]{
  if(!Array.isArray(value)||value.length>100)throw Error('Conturul acceptă maximum 100 de puncte.');
  const points=value.map(raw=>{const p=object(raw);if(typeof p.x!=='number'||typeof p.y!=='number'||!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<0||p.x>1||p.y<0||p.y>1)throw Error('Punctele suprafeței trebuie să fie pe fotografie.');return {x:p.x,y:p.y};});
  if(!points.length)return points;
  if(points.length<3)throw Error('Închide un contur cu minimum trei puncte.');
  let twiceArea=0;
  const on=(a:SurfacePoint,b:SurfacePoint,p:SurfacePoint)=>Math.abs(cross(a,b,p))<1e-10&&p.x>=Math.min(a.x,b.x)-1e-10&&p.x<=Math.max(a.x,b.x)+1e-10&&p.y>=Math.min(a.y,b.y)-1e-10&&p.y<=Math.max(a.y,b.y)+1e-10;
  for(let i=0;i<points.length;i++){
    const a=points[i],b=points[(i+1)%points.length];if(Math.hypot(a.x-b.x,a.y-b.y)<.001)throw Error('Punctele conturului sunt prea apropiate.');twiceArea+=a.x*b.y-b.x*a.y;
    for(let j=i+1;j<points.length;j++){
      if(j===i+1||i===0&&j===points.length-1)continue;
      const c=points[j],d=points[(j+1)%points.length];
      if(cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0||on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b))throw Error('Conturul nu poate avea laturi care se intersectează. Folosește Undo.');
    }
  }
  if(Math.abs(twiceArea)<.000001)throw Error('Conturul trebuie să delimiteze o suprafață.');
  return points;
}
/** Values are always recomputed from references; client-supplied areas are never trusted. */
export function validatePhotoSurfaces(value:unknown,dimensions:PhotoDimension[]):PhotoSurface[]{
  if(value===undefined)return [];
  if(!Array.isArray(value)||value.length>100)throw Error('Maximum 100 de suprafețe pe fotografie.');
  const seen=new Set(dimensions.map(d=>d.id)),labels=new Set<string>();
  const surfaces:PhotoSurface[]=value.map(raw=>{
    const row=object(raw),source=object(row.source);
    if(!id(row.id)||seen.has(row.id)||typeof row.label!=='string'||!/^S[1-9]\d{0,5}$/.test(row.label)||labels.has(row.label))throw Error('Identificator de suprafață invalid.');seen.add(row.id);labels.add(row.label);
    if(typeof row.name!=='string'||!row.name.trim()||row.name.length>120||typeof row.showLegend!=='boolean'||typeof row.color!=='string'||!/^#[0-9a-f]{6}$/i.test(row.color))throw Error('Completează denumirea și opțiunile suprafeței.');
    if(!id(source.a)||!id(source.b)||source.a===source.b||!['dimensions','formula'].includes(String(source.kind))||source.kind==='formula'&&!['add','subtract'].includes(String(source.operation)))throw Error('Selectează două cote sau două suprafețe diferite.');
    return {id:row.id,label:row.label,name:row.name.trim(),showLegend:row.showLegend,color:row.color,source:source.kind==='dimensions'?{kind:'dimensions',a:source.a,b:source.b}:{kind:'formula',a:source.a,b:source.b,operation:source.operation as 'add'|'subtract'},polygon:validateSurfacePolygon(row.polygon||[]),area:0};
  });
  const byId=new Map(surfaces.map(s=>[s.id,s])),values=new Map(dimensions.map(d=>[d.id,d.value])),visiting=new Set<string>(),done=new Set<string>();
  const calculate=(s:PhotoSurface):number=>{
    if(done.has(s.id))return s.area;if(visiting.has(s.id))throw Error('Formula suprafețelor conține o dependență circulară.');visiting.add(s.id);
    if(s.source.kind==='dimensions'){
      const a=values.get(s.source.a),b=values.get(s.source.b);if(a===undefined||b===undefined)throw Error(`${s.label} folosește o cotă eliminată. Șterge întâi suprafața sau păstrează cota.`);if(!a||!b)throw Error(`${s.label} folosește o cotă nemăsurată. Măsoară întâi ambele cote.`);s.area=a*b/1000000;
    }else{
      const a=byId.get(s.source.a),b=byId.get(s.source.b);if(!a||!b)throw Error(`${s.label} folosește o suprafață eliminată. Șterge întâi rezultatul care depinde de ea.`);
      const left=calculate(a),right=calculate(b);s.area=s.source.operation==='add'?left+right:left-right;
    }
    if(!Number.isFinite(s.area)||s.area<0||s.area>1e10)throw Error(`${s.label}: aria calculată este negativă sau invalidă. Verifică ordinea suprafețelor și cotele.`);
    visiting.delete(s.id);done.add(s.id);return s.area;
  };surfaces.forEach(calculate);return surfaces;
}
export const nextSurfaceLabel=(surfaces:PhotoSurface[])=>'S'+(1+Math.max(0,...surfaces.map(s=>Number(s.label.slice(1))||0)));
export const surfaceAreaText=(area:number)=>area.toLocaleString('ro-RO',{maximumFractionDigits:4})+' m²';
export function surfaceLabelPoint(polygon:SurfacePoint[]):SurfacePoint{return polygon.length?{x:polygon.reduce((n,p)=>n+p.x,0)/polygon.length,y:polygon.reduce((n,p)=>n+p.y,0)/polygon.length}:{x:.5,y:.5};}
