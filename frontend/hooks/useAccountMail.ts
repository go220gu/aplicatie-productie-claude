"use client";
import {useEffect,useState} from 'react';
import pb from '@/lib/pocketbase';

export function useAccountMail(){
  const [enabled,setEnabled]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    pb.send<{policy:number;enabled:boolean}>('/api/vertex-account-mail',{
      method:'GET',cache:'no-store',requestKey:null,signal:controller.signal,
    }).then(data=>{
      if(!controller.signal.aborted)setEnabled(data.policy===1 && data.enabled===true);
    }).catch(()=>{ /* A local installation without mail uses administrator recovery. */ });
    return ()=>controller.abort();
  },[]);
  return enabled;
}
