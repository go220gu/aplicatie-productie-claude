"use client";
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {GripVertical,PanelLeftClose,PanelLeftOpen} from 'lucide-react';
import {fitFloatingPosition,nearestFloatingEdge,type FloatingEdge} from '@/lib/mobileDesktop';

/** Physical CSS pixels: keep the user's anchor across keyboard fitting and zoom. */
export default function FloatingMobilePanel({children,scale,storageKey,initialY=70,label,dockable=false}:{children:ReactNode;scale:number;storageKey:string;initialY?:number;label:string;dockable?:boolean}){
  const [saved]=useState(()=>{try{const value=JSON.parse(localStorage.getItem(storageKey)||sessionStorage.getItem(storageKey)||'null');if(Number.isFinite(value?.x)&&Number.isFinite(value?.y))return {x:Number(value.x),y:Number(value.y),edge:(['left','right','top','bottom'].includes(value.edge)?value.edge:null) as FloatingEdge,collapsed:!!value.collapsed};}catch{/* Optional persistence. */}return {x:8,y:initialY,edge:null as FloatingEdge,collapsed:false};});
  const [position,setPosition]=useState({x:saved.x,y:saved.y}),[collapsed,setCollapsed]=useState(dockable&&saved.collapsed);
  const preferred=useRef({x:saved.x,y:saved.y}),edge=useRef<FloatingEdge>(dockable?saved.edge:null),panel=useRef<HTMLDivElement>(null),drag=useRef<{id:number;x:number;y:number;left:number;top:number}|null>(null);
  const metrics=()=>{const view=window.visualViewport,bounds=panel.current?.getBoundingClientRect();return {view,viewport:{width:(view?.width||innerWidth)*scale,height:(view?.height||innerHeight)*scale},box:{width:(bounds?.width||100)*scale,height:(bounds?.height||40)*scale}};};
  const fit=(value:{x:number;y:number},anchored=true)=>{const {view,viewport,box}=metrics(),next=fitFloatingPosition(value,viewport,box,anchored?edge.current:null);return {x:next.x+(view?.offsetLeft||0)*scale,y:next.y+(view?.offsetTop||0)*scale};};
  const persist=(minimized=collapsed)=>{try{const value=JSON.stringify({...preferred.current,edge:edge.current,collapsed:minimized});localStorage.setItem(storageKey,value);sessionStorage.setItem(storageKey,value);}catch{/* Position stays for this mount. */}};
  useEffect(()=>{const update=()=>setPosition(old=>{const next=fit(preferred.current);return next.x===old.x&&next.y===old.y?old:next;});const timer=setTimeout(update,50),observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(update):null;if(panel.current)observer?.observe(panel.current);window.visualViewport?.addEventListener('resize',update);window.visualViewport?.addEventListener('scroll',update);window.addEventListener('resize',update);return()=>{clearTimeout(timer);observer?.disconnect();window.visualViewport?.removeEventListener('resize',update);window.visualViewport?.removeEventListener('scroll',update);window.removeEventListener('resize',update);};},[scale,collapsed]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={panel} data-mobile-tools data-floating-panel={storageKey} style={{position:'fixed',left:position.x,top:position.y,zoom:1/scale,zIndex:2147483200,maxWidth:'calc(100vw - 8px)',border:'1px solid #cbd5e1',borderRadius:8,background:'#ffffffed',boxShadow:'0 3px 12px #0003',fontFamily:'system-ui',color:'#1e293b'}}>
    <div style={{display:'flex',alignItems:'flex-start',padding:2,gap:2}}>
      <button type="button" title={`Mută ${label}${dockable?' · trage spre margine pentru ancorare':''}`} aria-label={`Mută ${label}`} style={{width:20,minHeight:30,cursor:'grab',touchAction:'none',borderRadius:5,color:'#64748b'}}
        onPointerDown={event=>{event.preventDefault();event.currentTarget.setPointerCapture(event.pointerId);drag.current={id:event.pointerId,x:event.clientX,y:event.clientY,left:position.x,top:position.y};}}
        onPointerMove={event=>{const current=drag.current;if(!current||current.id!==event.pointerId)return;edge.current=null;const {view}=metrics(),next=fit({x:current.left+(event.clientX-current.x)*scale-(view?.offsetLeft||0)*scale,y:current.top+(event.clientY-current.y)*scale-(view?.offsetTop||0)*scale},false);preferred.current={x:next.x-(view?.offsetLeft||0)*scale,y:next.y-(view?.offsetTop||0)*scale};setPosition(next);}}
        onPointerUp={event=>{if(drag.current?.id!==event.pointerId)return;drag.current=null;if(dockable){const {viewport,box}=metrics();edge.current=nearestFloatingEdge(preferred.current,viewport,box);setPosition(fit(preferred.current));}persist();}}
        onPointerCancel={()=>{drag.current=null;setPosition(fit(preferred.current));}}><GripVertical size={16}/></button>
      <div hidden={collapsed} style={{minWidth:0}}>{children}</div>
      {dockable&&<button type="button" aria-label={collapsed?'Extinde bara mobilă':'Minimizează bara mobilă'} title={collapsed?'Extinde bara mobilă':'Minimizează bara mobilă'} aria-expanded={!collapsed} style={{width:28,height:30,display:'flex',alignItems:'center',justifyContent:'center',borderRadius:5,color:'#475569'}} onPointerDown={event=>event.preventDefault()} onMouseDown={event=>event.preventDefault()} onClick={()=>{const next=!collapsed;setCollapsed(next);persist(next);}}>{collapsed?<PanelLeftOpen size={16}/>:<PanelLeftClose size={16}/>}</button>}
    </div>
  </div>;
}
