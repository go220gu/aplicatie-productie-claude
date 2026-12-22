import pb from './pocketbase';
import {withRequestTimeout} from './requestTimeout';
import {normalizeTutorialProgress,tutorialStorageKey,type TutorialAction,type TutorialId,type TutorialProgress} from './guidedTours';
const reads=new Map<string,Promise<TutorialProgress>>();
export async function requestTutorialProgress(userId:string,tour:TutorialId,action?:TutorialAction):Promise<TutorialProgress>{
  const key=tutorialStorageKey(userId,tour);
  const work=async()=>withRequestTimeout(12000,undefined,async signal=>{
    if(pb.authStore.record?.id!==userId)throw Error('Sesiunea s-a schimbat.');
    const response=await fetch(`/api/guided-tours?tour=${encodeURIComponent(tour)}`,{method:action?'POST':'GET',cache:'no-store',signal,headers:{Authorization:`Bearer ${pb.authStore.token}`,...(action?{'Content-Type':'application/json'}:{})},...(action?{body:JSON.stringify({tour,action})}:{})});
    const data=await response.json();
    if(!response.ok)throw Error('Parcurgerea ghidului nu a putut fi sincronizată.');
    if(pb.authStore.record?.id!==userId)throw Error('Sesiunea s-a schimbat.');
    const remote=normalizeTutorialProgress(data),local=localTutorialProgress(userId,tour);
    if(!action&&local.dismissed&&(!remote.dismissed||local.completed&&!remote.completed))return requestTutorialProgress(userId,tour,local.completed?'complete':'dismiss');
    const progress=normalizeTutorialProgress({dismissed:remote.dismissed||local.dismissed,completed:remote.completed||local.completed});
    try{localStorage.setItem(key,JSON.stringify(progress));}catch{/* The guide works without local storage. */}
    return progress;
  });
  if(action){const result=await work();reads.set(key,Promise.resolve(result));return result;}
  let pending=reads.get(key);
  if(!pending){pending=work().catch(error=>{reads.delete(key);throw error;});reads.set(key,pending);}
  return pending;
}
export function localTutorialProgress(userId:string,tour:TutorialId):TutorialProgress{
  try{return normalizeTutorialProgress(JSON.parse(localStorage.getItem(tutorialStorageKey(userId,tour))||'null'));}catch{return {dismissed:false,completed:false};}
}
