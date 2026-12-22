import type {PhotoDimension,PhotoDimensionPlacement} from './surveyJobs';
type Point={x:number;y:number};
export function placeSurveyDimension(placement:PhotoDimensionPlacement|undefined,target:Point,part:'label'|'rail'):PhotoDimensionPlacement {
  return part==='label'?{...placement,label:{...target}}:{rail:{...target}};
}
/** Shared dimension geometry for SVG and PDF. Short spans use an offset rail and outward tails. */
export function surveyDimensionLayout(d:PhotoDimension,width:number,height:number,size:number){
  const a={x:d.a.x*width,y:d.a.y*height},b={x:d.b.x*width,y:d.b.y*height};
  const length=Math.hypot(b.x-a.x,b.y-a.y),u={x:(b.x-a.x)/length,y:(b.y-a.y)/length};
  let n={x:u.y,y:-u.x};
  const short=length<size*4;
  let offset=short?size*1.6:0;
  const midpoint={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
  // Place the badge/rail toward the interior when a feature touches the image edge.
  const padding=offset+size*2;
  if(midpoint.x+n.x*padding<size||midpoint.x+n.x*padding>width-size||midpoint.y+n.y*padding<size||midpoint.y+n.y*padding>height-size)n={x:-n.x,y:-n.y};
  if(d.placement?.rail){const target={x:d.placement.rail.x*width,y:d.placement.rail.y*height};offset=(target.x-midpoint.x)*n.x+(target.y-midpoint.y)*n.y;}
  const move=(p:Point,axis:Point,distance:number)=>({x:p.x+axis.x*distance,y:p.y+axis.y*distance});
  const start=move(a,n,offset),end=move(b,n,offset),arrow=size*.75;
  const triangle=(tip:Point,sign:number)=>{const center=move(tip,u,sign*arrow);return [tip,move(center,n,arrow*.38),move(center,n,-arrow*.38)];};
  const lineStart=short?move(start,u,-size*1.5):start,lineEnd=short?move(end,u,size*1.5):end;
  // The white contrast stroke is recessed: it can never overshoot an arrow tip.
  const haloStart=short?lineStart:move(start,u,Math.min(arrow,length/3)),haloEnd=short?lineEnd:move(end,u,-Math.min(arrow,length/3));
  const center={x:(start.x+end.x)/2,y:(start.y+end.y)/2};
  const label=d.placement?.label?{x:d.placement.label.x*width,y:d.placement.label.y*height}:move(center,n,size*1.15*(offset<0?-1:1));
  label.x=Math.max(size,Math.min(width-size,label.x));label.y=Math.max(size,Math.min(height-size,label.y));
  const labelLeader=d.placement?.label&&Math.hypot(label.x-center.x,label.y-center.y)>size*1.8?{start:center,end:label}:undefined;
  return {a,b,start,end,lineStart,lineEnd,haloStart,haloEnd,label,labelLeader,short,extended:Math.abs(offset)>.001,arrows:[triangle(start,short?-1:1),triangle(end,short?1:-1)]};
}
