import pb from './pocketbase';
export async function surveysRequest<T>(path='',body?:unknown,signal?:AbortSignal):Promise<T>{
  const identity=pb.authStore.record?.id;if(!identity)throw Error('Autentifică-te pentru a continua.');
  const multipart=body instanceof FormData;
  const response=await fetch('/api/surveys'+path,{method:body===undefined?'GET':'POST',headers:{Authorization:`Bearer ${pb.authStore.token}`,...(body===undefined||multipart?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:multipart?body:JSON.stringify(body),cache:'no-store',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(110000)]):AbortSignal.timeout(110000)});
  if(pb.authStore.record?.id!==identity)throw Error('Sesiunea s-a schimbat. Reîncarcă pagina.');const data=await response.json();if(!response.ok)throw Error(data.error||'Operațiunea nu a reușit.');return data;
}
export async function surveyPhotoURL(id:string,signal:AbortSignal,index=0){const identity=pb.authStore.record?.id;const response=await fetch(`/api/surveys/${id}/image?index=${index}`,{headers:{Authorization:`Bearer ${pb.authStore.token}`},signal:AbortSignal.any([signal,AbortSignal.timeout(20000)]),cache:'no-store'});if(!response.ok)throw Error('Fotografia nu poate fi încărcată.');const blob=await response.blob();if(pb.authStore.record?.id!==identity)throw Error('Sesiunea s-a schimbat.');return URL.createObjectURL(blob);}
