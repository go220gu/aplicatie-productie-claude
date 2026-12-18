"use client";
import {useRef,useState,type PointerEvent,type MouseEvent} from 'react';
import {clampPhotoView,initialPhotoView,pinchPhotoView,photoSwipeDirection,type PhotoView,type PhotoScreenPoint} from '@/lib/surveyPhotoGestures';
type Gesture={start:PhotoScreenPoint;view:PhotoView;distance:number;anchor:PhotoScreenPoint;units:number;at:number;multiple:boolean;moved:boolean};
const middle=(a:PhotoScreenPoint,b:PhotoScreenPoint)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
export function useSurveyPhotoGestures({enabled,width,height,onSwipe,initialView=initialPhotoView}:{enabled:boolean;width:number;height:number;onSwipe:(direction:-1|1)=>void;initialView?:PhotoView}){
  const [view,setView]=useState<PhotoView>(clampPhotoView(initialView)),current=useRef<PhotoView>(clampPhotoView(initialView)),pointers=useRef(new Map<number,PhotoScreenPoint>()),gesture=useRef<Gesture|null>(null),suppressClick=useRef(false);
  const apply=(next:PhotoView)=>{current.current=clampPhotoView(next);setView(current.current);};
  const begin=(element:SVGSVGElement,multiple:boolean)=>{
    const values=[...pointers.current.values()],start=values.length>=2?middle(values[0],values[1]):values[0];if(!start)return;
    const matrix=element.getScreenCTM();if(!matrix)return;
    const point=element.createSVGPoint();point.x=start.x;point.y=start.y;const mapped=point.matrixTransform(matrix.inverse());
    gesture.current={start,view:current.current,distance:values.length>=2?Math.max(1,Math.hypot(values[1].x-values[0].x,values[1].y-values[0].y)):0,anchor:{x:mapped.x/width,y:mapped.y/height},units:1/(Math.hypot(matrix.a,matrix.b)||1),at:Date.now(),multiple,moved:false};
  };
  const clear=()=>{pointers.current.clear();gesture.current=null;};
  return {view,setZoom:(zoom:number)=>{clear();apply({...current.current,zoom});},reset:()=>{clear();apply(initialPhotoView);},handlers:{
    onPointerDownCapture:(event:PointerEvent<SVGSVGElement>)=>{
      if(!enabled||event.pointerType==='mouse'&&event.button!==0)return;
      if(!pointers.current.size)suppressClick.current=false;
      pointers.current.set(event.pointerId,{x:event.clientX,y:event.clientY});
      if(pointers.current.size>1)suppressClick.current=true;
      begin(event.currentTarget,pointers.current.size>1);
    },
    onPointerMoveCapture:(event:PointerEvent<SVGSVGElement>)=>{
      if(!enabled){clear();return;}if(!pointers.current.has(event.pointerId))return;
      pointers.current.set(event.pointerId,{x:event.clientX,y:event.clientY});const state=gesture.current;if(!state)return;
      const values=[...pointers.current.values()],multi=values.length>=2,point=multi?middle(values[0],values[1]):values[0],delta={x:point.x-state.start.x,y:point.y-state.start.y};
      if(multi||Math.hypot(delta.x,delta.y)>6){state.moved=true;suppressClick.current=true;event.preventDefault();event.currentTarget.setPointerCapture(event.pointerId);}
      if(multi){const ratio=Math.hypot(values[1].x-values[0].x,values[1].y-values[0].y)/state.distance;apply(pinchPhotoView(state.view,state.anchor,ratio,delta,state.units,width,height));}
      else if(state.view.zoom>1.02)apply(clampPhotoView({...state.view,cx:state.view.cx-delta.x*state.units/width,cy:state.view.cy-delta.y*state.units/height}));
    },
    onPointerUpCapture:(event:PointerEvent<SVGSVGElement>)=>{
      if(!pointers.current.has(event.pointerId))return;const state=gesture.current;pointers.current.delete(event.pointerId);
      if(pointers.current.size){begin(event.currentTarget,true);return;}
      gesture.current=null;
      if(enabled&&state&&!state.multiple&&state.view.zoom<=1.02){const direction=photoSwipeDirection(event.clientX-state.start.x,event.clientY-state.start.y,Date.now()-state.at);if(direction){suppressClick.current=true;onSwipe(direction);}}
    },
    onPointerCancelCapture:(event:PointerEvent<SVGSVGElement>)=>{if(!pointers.current.has(event.pointerId))return;suppressClick.current=true;pointers.current.delete(event.pointerId);if(pointers.current.size)begin(event.currentTarget,true);else gesture.current=null;},
    onLostPointerCapture:(event:PointerEvent<SVGSVGElement>)=>{
      // Touch initially captures the <image> or dimension under the finger.
      // Moving capture to our SVG emits a bubbling loss on that child: the SVG
      // still owns the gesture. Only a genuine loss on the SVG cancels it.
      if(event.target!==event.currentTarget)return;
      if(pointers.current.has(event.pointerId)){suppressClick.current=true;clear();}
    },
    onClickCapture:(event:MouseEvent<SVGSVGElement>)=>{if(suppressClick.current){event.preventDefault();event.stopPropagation();}},
  }};
}
