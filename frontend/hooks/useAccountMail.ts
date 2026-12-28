"use client";
import {useEffect,useState} from 'react';
import pb from '@/lib/pocketbase';

/** Se pot trimite coduri pe e-mail? Fără cont de trimitere, parola uitată o schimbă administratorul. */
export function useAccountMail(){
  const [enabled,setEnabled]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    pb.send<{email:boolean}>('/api/craftelis/cont/stare',{method:'GET',cache:'no-store',requestKey:null,signal:controller.signal})
      .then(data=>{if(!controller.signal.aborted)setEnabled(data.email===true);}).catch(()=>{ /* server oprit */ });
    return ()=>controller.abort();
  },[]);
  return enabled;
}
