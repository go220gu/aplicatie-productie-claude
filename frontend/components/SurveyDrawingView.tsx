'use client';
import { useRef, type PointerEvent } from 'react';
import { surveyLayout, type SurveyDrawing } from '@/lib/surveys';
import { nearestSurveyPoint,surveyPointRadius } from '@/lib/surveyPointHandles';
import {surveyDimensionMark} from '@/lib/surveyDiagram';
export default function SurveyDrawingView({drawing,calibrated=false,onMove,onPoint,onFocus}:{drawing:SurveyDrawing;calibrated?:boolean;onMove?:(id:string,x:number,y:number)=>void;onPoint?:(id:string)=>void;onFocus?:(id:string)=>void}){
  const dragging=useRef<string|null>(null),layout=calibrated?surveyLayout(drawing).points:drawing.points;
  const point=(id:string)=>layout.find(p=>p.id===id)!;
  const move=(event:PointerEvent<SVGSVGElement>)=>{if(!dragging.current||!onMove||calibrated)return;const rect=event.currentTarget.getBoundingClientRect();const side=Math.min(rect.width,rect.height),left=rect.left+(rect.width-side)/2,top=rect.top+(rect.height-side)/2;onMove(dragging.current,Math.max(30,Math.min(970,(event.clientX-left)/side*1000)),Math.max(30,Math.min(970,(event.clientY-top)/side*1000)));};
  return <svg viewBox="0 0 1000 1000" role="img" aria-label="Schiță releveu cu cote" className="aspect-square w-full rounded border bg-white" onPointerMove={move} onPointerUp={()=>{dragging.current=null;}} onPointerCancel={()=>{dragging.current=null;}}>
    {drawing.lines.map(line=>{const a=point(line.a),b=point(line.b);return <line key={line.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={line.kind==='opening'?'#0284c7':line.kind==='detail'?'#94a3b8':'#0f172a'} strokeWidth={line.kind==='outline'?5:3}/>;})}
    {drawing.dimensions.map((dimension,index)=>{const {a,b,x1,y1,x2,y2,labelX,labelY,label,color}=surveyDimensionMark(dimension,index,layout);return <g key={dimension.id} onClick={()=>onFocus?.(dimension.id)} className="cursor-pointer"><line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={3} strokeDasharray={dimension.value===null?'8 5':undefined}/><line x1={a.x} y1={a.y} x2={x1} y2={y1} stroke="#cbd5e1"/><line x1={b.x} y1={b.y} x2={x2} y2={y2} stroke="#cbd5e1"/><text x={labelX} y={labelY} textAnchor="middle" fontSize={23} fill={dimension.source==='calculated'?'#0e7490':'#0a4b51'} stroke="white" strokeWidth={6} paintOrder="stroke">{label}</text></g>;})}
    {drawing.points.map(p=>{
      const rendered=point(p.id),interactive=!!onPoint||!!onMove&&!calibrated;
      return <g key={p.id}>
        {interactive&&<circle cx={rendered.x} cy={rendered.y} r={24} fill="transparent" style={{touchAction:'none',cursor:onPoint?'crosshair':'move'}} onPointerDown={event=>{
          event.preventDefault();const rect=event.currentTarget.ownerSVGElement!.getBoundingClientRect(),side=Math.min(rect.width,rect.height);
          if(!side)return;const x=(event.clientX-rect.left-(rect.width-side)/2)/side*1000,y=(event.clientY-rect.top-(rect.height-side)/2)/side*1000;
          const nearest=nearestSurveyPoint(layout,x,y);if(!nearest)return;
          if(onPoint){onPoint(nearest.id);return;}
          if(onMove&&!calibrated){dragging.current=nearest.id;event.currentTarget.setPointerCapture(event.pointerId);}
        }}/>}
        <circle cx={rendered.x} cy={rendered.y} r={surveyPointRadius(rendered,layout,interactive)} fill={onPoint?'#f97316':'#0d5f66'} pointerEvents="none"/>
        {onPoint&&<text x={rendered.x+18} y={rendered.y-12} fontSize={22} pointerEvents="none">{p.id}</text>}
      </g>;
    })}
  </svg>;
}
