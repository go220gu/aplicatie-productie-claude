"use client";
import {useLayoutEffect,useRef} from 'react';

/** Restore this navigation pane independently from page/window scrolling.
 * Its content can grow after permissions, logo or administration are loaded. */
export function useSidebarScroll(key:string,ready:boolean) {
  const scrollRef=useRef<HTMLDivElement>(null),contentRef=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const element=scrollRef.current,content=contentRef.current;if(!ready||!element||!content)return;
    let desired=0,interacted=false;
    try {const saved=Number(sessionStorage.getItem(key));if(Number.isFinite(saved)&&saved>=0)desired=saved;}catch{/* Storage is optional. */}
    const persist=()=>{try{sessionStorage.setItem(key,String(element.scrollTop));}catch{/* Storage is optional. */}};
    const restore=()=>{if(!interacted)element.scrollTop=Math.min(desired,Math.max(0,element.scrollHeight-element.clientHeight));};
    const observer=new ResizeObserver(restore);
    const takeControl=()=>{interacted=true;observer.disconnect();};
    const scrolled=()=>{if(interacted)persist();};
    const clicked=()=>{takeControl();persist();};
    restore();observer.observe(content);
    const frame=requestAnimationFrame(restore);
    element.addEventListener('scroll',scrolled,{passive:true});
    for(const event of ['wheel','touchstart','pointerdown','keydown'])element.addEventListener(event,takeControl,{passive:true});
    element.addEventListener('click',clicked,true);
    return()=>{
      cancelAnimationFrame(frame);observer.disconnect();
      if(interacted)persist();
      element.removeEventListener('scroll',scrolled);element.removeEventListener('click',clicked,true);
      for(const event of ['wheel','touchstart','pointerdown','keydown'])element.removeEventListener(event,takeControl);
    };
  },[key,ready]);
  return {scrollRef,contentRef};
}
