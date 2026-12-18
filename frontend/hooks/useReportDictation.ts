'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
type SpeechResultEvent = {resultIndex:number;results:ArrayLike<{isFinal:boolean;[index:number]:{transcript:string}}>};
type Recognition = {lang:string; continuous:boolean; interimResults:boolean; onresult:((event:SpeechResultEvent)=>void)|null; onerror:((event:{error:string})=>void)|null; onend:(()=>void)|null; start:()=>void; stop:()=>void; abort:()=>void};
export function useReportDictation(append:(text:string)=>void) {
  const [listening,setListening]=useState(false),[error,setError]=useState(''),[interim,setInterim]=useState('');
  const recognition=useRef<Recognition | null>(null), callback=useRef(append);
  useEffect(()=>{callback.current=append;},[append]);
  const stop=()=>recognition.current?.stop();
  const cancel=useCallback(()=>{const current=recognition.current;if(current){current.onresult=null;current.onerror=null;current.onend=null;current.abort();recognition.current=null;}setListening(false);setInterim('');},[]);
  useEffect(()=>()=>{const current=recognition.current; if(current){current.onresult=null;current.onerror=null;current.onend=null;current.abort();}},[]);
  const start=()=>{
    setError('');
    const browser=window as unknown as {SpeechRecognition?:new()=>Recognition;webkitSpeechRecognition?:new()=>Recognition};
    const Constructor=browser.SpeechRecognition || browser.webkitSpeechRecognition;
    if(!Constructor){setError('Dictarea nu este disponibilă în acest browser. Poți folosi microfonul tastaturii telefonului.');return;}
    const current=new Constructor(); recognition.current=current; current.lang='ro-RO';current.continuous=true;current.interimResults=true;
    current.onresult=event=>{let pending='';for(let i=event.resultIndex;i<event.results.length;i++){const text=String(event.results[i][0].transcript);if(event.results[i].isFinal)callback.current(text);else pending+=text;}setInterim(pending);};
    current.onerror=event=>{setError(event.error==='not-allowed' ? 'Permite accesul la microfon sau folosește tastatura.' : 'Dictarea s-a oprit. Poți reîncerca sau scrie textul.');};
    current.onend=()=>{setListening(false);setInterim('');};
    try {current.start();setListening(true);}catch {setError('Microfonul nu a putut fi pornit.');}
  };
  return {listening,error,interim,toggle:()=>listening?stop():start(),stop,cancel};
}
