import pb from './pocketbase';
export const surveyRequestId=()=>crypto.randomUUID().replaceAll('-','').slice(0,15);
export async function deleteSurveyJob(id:string){
  const identity=pb.authStore.record?.id;
  for(let attempt=0;attempt<200;attempt++){
    if(!identity||pb.authStore.record?.id!==identity)throw Error('Sesiunea s-a schimbat.');
    const result=await surveyJobsRequest<{removed:boolean}>(`/${id}/delete`,{});
    if(result.removed){window.dispatchEvent(new CustomEvent('survey-job-deleted',{detail:{id}}));return;}
  }
  throw Error('Ștergerea a început. Reîncearcă pentru a curăța fișierele rămase.');
}
export async function surveyJobsRequest<T>(path='',body?:unknown,signal?:AbortSignal):Promise<T>{
  const identity=pb.authStore.record?.id,token=pb.authStore.token;if(!identity||!token)throw Error('Autentifică-te pentru a continua.');
  const multipart=body instanceof FormData,response=await fetch('/api/survey-jobs'+path,{method:body===undefined?'GET':'POST',headers:{Authorization:`Bearer ${token}`,...(body===undefined||multipart?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:multipart?body:JSON.stringify(body),cache:'no-store',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(60000)]):AbortSignal.timeout(60000)});
  if(pb.authStore.record?.id!==identity)throw Error('Sesiunea s-a schimbat. Datele nu au fost aplicate altui cont.');
  const data=await response.json();if(!response.ok)throw Error(data.error||'Operațiunea nu a reușit.');return data;
}
export async function surveyJobAsset(job:string,path:string,signal:AbortSignal){const identity=pb.authStore.record?.id;const response=await fetch(`/api/survey-jobs/${job}/${path}`,{headers:{Authorization:`Bearer ${pb.authStore.token}`},cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(20000)])});if(!response.ok)throw Error('Fișierul nu poate fi încărcat.');const blob=await response.blob();if(pb.authStore.record?.id!==identity)throw Error('Sesiunea s-a schimbat.');return URL.createObjectURL(blob);}
