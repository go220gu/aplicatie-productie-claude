import pb from './pocketbase';
type QueuedEvent={event:string;orderId:string;eventId:string;payload:Record<string,unknown>;actor:string;mentioned?:string[];failed?:string};
let active=false,loaded=false,checked=0,cacheActor='';
export function cachedCenterActive(){const actor=String(pb.authStore.record?.id||'');if(cacheActor!==actor){cacheActor=actor;loaded=false;checked=0;try{active=sessionStorage.getItem('notification-center:'+actor)==='1';}catch{active=false;}}return active;}
export function setCenterActive(value:boolean){cachedCenterActive();active=value;loaded=true;checked=Date.now();try{sessionStorage.setItem('notification-center:'+cacheActor,value?'1':'0');}catch{/* Optional mode cache only. */}}
export async function centerRequest(path='',body?:unknown){
  const response=await fetch('/api/notification-center'+(path?'/'+path:''),{method:body===undefined?'GET':'POST',headers:{Authorization:`Bearer ${pb.authStore.token}`,...body!==undefined?{'Content-Type':'application/json'}:{}},cache:'no-store',signal:AbortSignal.timeout(25000),...body!==undefined?{body:JSON.stringify(body)}:{}});
  const data=await response.json();if(!response.ok)throw Object.assign(Error(data.error||'Notificările nu sunt disponibile.'),{status:response.status,...typeof data.retryable==='boolean'?{retryable:data.retryable}:{}});return data;
}
export async function isCenterActive(){cachedCenterActive();if(loaded&&Date.now()-checked<30000)return active;try{const data=await centerRequest();setCenterActive(!!data.enabled);}catch{/* Keep the last known mode while offline. */}return active;}
let db: Promise<IDBDatabase> | undefined;
function database() {
  return db ||= new Promise<IDBDatabase>((resolve,reject)=>{const request=indexedDB.open('production-notification-outbox-v1',1);request.onupgradeneeded=()=>{const store=request.result.createObjectStore('events',{keyPath:'eventId'});store.createIndex('actor','actor');};request.onsuccess=()=>resolve(request.result);request.onerror=()=>{db=undefined;reject(request.error);};});
}
async function queuedEvents():Promise<QueuedEvent[]> {const databaseRef=await database();return new Promise((resolve,reject)=>{const transaction=databaseRef.transaction('events','readonly'),request=transaction.objectStore('events').index('actor').getAll(String(pb.authStore.record?.id||''));request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});}
async function writeEvent(event:QueuedEvent,remove=false){const databaseRef=await database();return new Promise<void>((resolve,reject)=>{const transaction=databaseRef.transaction('events','readwrite'),store=transaction.objectStore('events');if(remove)store.delete(event.eventId);else store.put(event);transaction.oncomplete=()=>resolve();transaction.onerror=()=>reject(transaction.error);transaction.onabort=()=>reject(transaction.error);});}
let flushing=false;
export async function flushNotificationEvents(){if(flushing||!active||!navigator.onLine)return;flushing=true;try{for(const event of await queuedEvents()){if(event.actor!==pb.authStore.record?.id||event.failed)continue;try{const result=await centerRequest('events',event);if(result.handled)await writeEvent(event,true);}catch(e){if([400,403,404].includes(Number((e as {status?:number}).status))){await writeEvent({...event,failed:(e as Error).message});window.dispatchEvent(new CustomEvent('notification-center-error',{detail:'O notificare nu a putut fi validată: '+(e as Error).message}));continue;}throw e;}}}catch{window.dispatchEvent(new CustomEvent('notification-center-error',{detail:'Unele notificări așteaptă conexiunea și vor fi reîncercate.'}));}finally{flushing=false;}}
export async function routeNotificationEvent(event:string,payload:Record<string,unknown>,context:{comandaId?:string;link?:string;extraUserIds?:string[]}){
  if(!await isCenterActive())return false;
  const orderId=context.comandaId||/^\/comenzi\/([a-z0-9]{15})(?:[/?#]|$)/.exec(context.link||'')?.[1];
  if(!orderId)return true;
  const queued:QueuedEvent={event,orderId,eventId:crypto.randomUUID().replace(/-/g,'').slice(0,15),payload:Object.fromEntries(Object.entries(payload).filter(([,value])=>typeof value==='string').map(([key,value])=>[key,String(value).slice(0,1500)])),actor:String(pb.authStore.record?.id||''),mentioned:(context.extraUserIds||[]).slice(0,50)};
  try {await writeEvent(queued);}catch{
    try{await centerRequest('events',queued);return true;}catch{window.dispatchEvent(new CustomEvent('notification-center-error',{detail:'Nu am putut salva notificarea nici local, nici pe server. Modificarea lucrării este separată; notificarea necesită reîncercare.'}));return true;}
  }
  await flushNotificationEvents();return true;
}

export async function localNotificationSummary(){try{const events=await queuedEvents();return{pending:events.filter(e=>!e.failed).length,failed:events.filter(e=>e.failed).length};}catch{return{pending:0,failed:0};}}
export async function retryLocalNotifications(){for(const event of await queuedEvents())if(event.failed)await writeEvent({...event,failed:undefined});await flushNotificationEvents();}
export async function discardFailedNotifications(){for(const event of await queuedEvents())if(event.failed)await writeEvent(event,true);}
let deviceChecked=0,deviceActor='',deviceWarning='';
export function resetNativeDeviceSync(){deviceChecked=0;deviceWarning='';}
/** Refresh an existing native subscription without prompting for permission. */
export async function syncNativeDevice(publicKey:string){
  const actor=String(pb.authStore.record?.id||'');if(actor!==deviceActor){deviceActor=actor;deviceChecked=0;deviceWarning='';}
  if(Date.now()-deviceChecked<300000)return deviceWarning;deviceChecked=Date.now();
  if(!actor||!('Notification'in window)||Notification.permission!=='granted'||!navigator.serviceWorker)return '';
  const registration=await navigator.serviceWorker.getRegistration();if(!registration?.active?.scriptURL.endsWith('/notifications-sw.js'))return '';
  const subscription=await registration.pushManager.getSubscription();
  if(!subscription){if(localStorage.getItem('notification-device'))deviceWarning='Abonamentul acestui dispozitiv a expirat. Activează-l din nou din clopoțel.';return deviceWarning;}
  const key=subscription.options.applicationServerKey;
  if(key&&btoa(String.fromCharCode(...new Uint8Array(key))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')!==publicKey){deviceWarning='Cheia push s-a schimbat. Reactivează notificările pe acest dispozitiv.';return deviceWarning;}
  const result=await centerRequest('device',{subscription:subscription.toJSON(),label:navigator.userAgent.slice(0,100)});localStorage.setItem('notification-device',result.id);deviceWarning='';return '';
}
