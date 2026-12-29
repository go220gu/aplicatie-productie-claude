"use client";
import {useEffect,useRef,useState} from 'react';
import type {PhotoDimension} from '@/lib/surveyJobs';
/** Cotele din modul ruletă se văd imediat și se salvează pe rând, în fundal, fără să oprească desenatul. */
export function useSurveyRulerDraft({revision,onSave}:{revision:number;onSave:(cote:PhotoDimension[])=>Promise<void>}){
  const [cote,setCote]=useState<PhotoDimension[]|null>(null),[trecut,setTrecut]=useState<PhotoDimension[][]>([]),[salveaza,setSalveaza]=useState(false),[eroare,setEroare]=useState('');
  const curent=useRef<PhotoDimension[]|null>(null),salvat=useRef<PhotoDimension[]|null>(null),ultim=useRef({revision,onSave}),ruleaza=useRef<Promise<boolean>|null>(null);
  useEffect(()=>{ultim.current={revision,onSave};});
  const pune=(noi:PhotoDimension[]|null)=>{curent.current=noi;setCote(noi);};
  const trimite=()=>ruleaza.current??=(async()=>{
    setSalveaza(true);setEroare('');
    try{while(curent.current&&curent.current!==salvat.current){
      const acum=curent.current,{revision:veche,onSave:trimis}=ultim.current;await trimis(acum);salvat.current=acum;
      // Următoarea salvare are nevoie de revizia nouă a fotografiei, care ajunge odată cu redesenarea.
      for(let i=0;i<100&&ultim.current.revision===veche;i++)await new Promise(r=>setTimeout(r,20));
    }return true;}catch(e){setEroare((e as Error).message);return false;}finally{ruleaza.current=null;setSalveaza(false);}
  })();
  return {cote,salveaza,eroare,poateAnula:trecut.length>0,
    porneste:(initiale:PhotoDimension[])=>{salvat.current=initiale;setTrecut([]);setEroare('');pune(initiale);},
    schimba:(noi:PhotoDimension[])=>{const vechi=curent.current;if(!vechi)return;setTrecut(t=>[...t,vechi]);pune(noi);void trimite();},
    /** Întoarce cotele la care s-a revenit. */anuleaza:()=>{const vechi=trecut.at(-1);if(!vechi)return null;setTrecut(t=>t.slice(0,-1));pune(vechi);void trimite();return vechi;},
    trimite,opreste:()=>{pune(null);setTrecut([]);setEroare('');}};
}
