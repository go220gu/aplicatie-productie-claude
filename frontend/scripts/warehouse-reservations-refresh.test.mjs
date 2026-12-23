import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import test from 'node:test';
import * as jsx from 'react/jsx-runtime';
import ts from 'typescript';

const root=path.resolve(import.meta.dirname,'..');
const a='aaaaaaaaaaaaaaa',b='bbbbbbbbbbbbbbb',actorA='uuuuuuuuuuuuuuu',actorB='vvvvvvvvvvvvvvv';
const stockEvent='stock-reservations-updated';
const plain=value=>JSON.parse(JSON.stringify(value));
/** Execute the real provider/hooks with controlled React effects, transport and browser timers. */
function fixture(mode='warehouse'){
  let now=0,timerId=0,cursor=0,dirty=false,output,user=actorA,enabled=true,orderId=a,hold=false,ignoreAbort=false,failNext='',active=0,maxActive=0;
  const slots=[],effects=[],timers=new Map(),callbacks=new Map(),stopped=[],requests=[];
  const window=new EventTarget(),document=Object.assign(new EventTarget(),{visibilityState:'visible'}),navigator={onLine:true};
  const setTimer=(fn,delay,repeat=false)=>{const id=++timerId;timers.set(id,{fn,due:now+delay,delay,repeat});return id;};
  const clearTimer=id=>timers.delete(id);
  const same=(left,right)=>left&&right&&left.length===right.length&&left.every((value,index)=>Object.is(value,right[index]));
  const react={
    createContext:()=>({Provider:()=>null}),useContext:()=>null,lazy:()=>()=>null,Suspense:()=>null,
    useState(initial){const index=cursor++;if(!slots[index]){const slot={value:typeof initial==='function'?initial():initial};slot.set=value=>{const next=typeof value==='function'?value(slot.value):value;if(!Object.is(next,slot.value)){slot.value=next;dirty=true;}};slots[index]=slot;}return[slots[index].value,slots[index].set];},
    useRef(initial){const index=cursor++;return slots[index]||(slots[index]={current:initial});},
    useMemo(fn,deps){const index=cursor++;if(!slots[index]||!same(slots[index].deps,deps))slots[index]={deps,value:fn()};return slots[index].value;},
    useCallback(fn,deps){return this.useMemo(()=>fn,deps);},
    useEffect(fn,deps){const index=cursor++,old=slots[index];if(!old||!same(old.deps,deps)){const slot={deps,cleanup:old?.cleanup};slots[index]=slot;effects.push(()=>{slot.cleanup?.();slot.cleanup=fn();});}},
  };
  // Named React imports are called without a receiver.
  react.useCallback=(fn,deps)=>react.useMemo(()=>fn,deps);
  const pb={authStore:{token:'token-'+user,record:{id:user}},collection:name=>({subscribe:async(topic,callback)=>{assert.equal(topic,'*');const entry={callback,active:true};if(!callbacks.has(name))callbacks.set(name,[]);callbacks.get(name).push(entry);return()=>{entry.active=false;stopped.push(name);};}})};
  const build=(request,reserved=5)=>request.body?.action==='warehouse'?request.body.materialIds.map(id=>({id,nume:request.options.headers.Authorization,unit:'buc',physical:10,reserved,available:10-reserved,sources:[],incomplete:false})):{states:{[a]:{quantity:reserved}},canEdit:true};
  const fetch=(url,options)=>{
    const request={url,options,body:options.body?JSON.parse(options.body):undefined,settled:false};requests.push(request);active++;maxActive=Math.max(maxActive,active);
    return new Promise((resolve,reject)=>{
      const finish=(value,error)=>{if(request.settled)return;request.settled=true;active--;if(error)reject(error);else resolve(value);};
      request.resolve=(reserved=5)=>finish({ok:true,json:async()=>build(request,reserved)});
      request.reject=message=>finish({ok:false,json:async()=>({error:message})});
      if(!ignoreAbort){const abort=()=>finish(null,Object.assign(Error('Cancelled'),{name:'AbortError'}));options.signal.addEventListener('abort',abort,{once:true});if(options.signal.aborted)abort();}
      if(failNext){const message=failNext;failNext='';request.reject(message);}else if(!hold)request.resolve();
    });
  };
  class Clock extends Date{constructor(...args){super(...(args.length?args:[now]));}static now(){return now;}}
  const imports={react,'react/jsx-runtime':jsx,'@/lib/pocketbase':{default:pb},'@/context/AuthProvider':{useAuth:()=>({user:user?{id:user}:null})},'@/context/AppFeaturesProvider':{useAppFeature:()=>enabled}};
  const cache=new Map();
  function load(file){
    if(cache.has(file))return cache.get(file);
    const testModule={exports:{}};
    const source=ts.transpileModule(fs.readFileSync(path.join(root,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX},reportDiagnostics:true});assert.equal(source.diagnostics.length,0);
    vm.runInNewContext(source.outputText,{module: testModule,exports:testModule.exports,require:name=>{
      if(name in imports)return imports[name];
      if(name==='./pocketbase')return{default:pb};
      const target=name.startsWith('@/')?name.slice(2):path.posix.normalize(path.posix.join(path.posix.dirname(file),name));
      return load(target+(fs.existsSync(path.join(root,target+'.ts'))?'.ts':'.tsx'));
    },window,document,navigator,fetch,AbortController,Event,CustomEvent,URLSearchParams,Error,Date:Clock,setTimeout:(fn,delay)=>setTimer(fn,delay),clearTimeout:clearTimer,setInterval:(fn,delay)=>setTimer(fn,delay,true),clearInterval:clearTimer});
    cache.set(file,testModule.exports);return testModule.exports;
  }
  const api=load('hooks/useStockReservations.ts'),Provider=load('context/StockReservationsProvider.tsx').default;
  const render=()=>{cursor=0;dirty=false;output=mode==='warehouse'?Provider({children:null}):api.useStockReservations(orderId);const pending=effects.splice(0);pending.forEach(effect=>effect());return mode==='warehouse'?output.props.value:output;};
  const pump=async()=>{for(let n=0;n<40;n++){await Promise.resolve();if(dirty)render();}};
  const advance=async delay=>{
    const end=now+delay;await pump();
    for(;;){const next=[...timers].filter(([,timer])=>timer.due<=end).sort((a,b)=>a[1].due-b[1].due||a[0]-b[0])[0];if(!next)break;
      const [id,timer]=next;now=timer.due;if(timer.repeat)timer.due+=timer.delay;else timers.delete(id);timer.fn();await pump();
    }now=end;await pump();
  };
  const emit=(name,detail)=>window.dispatchEvent(Object.assign(new Event(name),detail?{detail}:{}));
  render();
  return{requests,stopped,api,get value(){return mode==='warehouse'?output.props.value:output;},get maxActive(){return maxActive;},get intervals(){return[...timers.values()].filter(timer=>timer.repeat).map(timer=>timer.delay);},
    pump,advance,emit,register:id=>{const stop=output.props.value.register(id);return stop;},
    realtime:(collection,record={id:a})=>(callbacks.get(collection)||[]).filter(entry=>entry.active).forEach(entry=>entry.callback({record,action:'update'})),
    storage:()=>window.dispatchEvent(Object.assign(new Event('storage'),{key:stockEvent,newValue:'old-tab-uuid'})),
    hidden:value=>{document.visibilityState=value?'hidden':'visible';document.dispatchEvent(new Event('visibilitychange'));},online:value=>{navigator.onLine=value;if(value)window.dispatchEvent(new Event('online'));},
    user:id=>{user=id;pb.authStore.record=id?{id}:null;pb.authStore.token='token-'+id;dirty=true;},feature:value=>{enabled=value;dirty=true;},order:id=>{orderId=id;dirty=true;},hold:value=>hold=value,ignoreAbort:()=>ignoreAbort=true,fail:message=>failNext=message,
    close:()=>slots.forEach(slot=>slot.cleanup?.()),
  };
}
test('warehouse idle reconciliation is once per minute: initial read plus 60 checks per hour',async()=>{
  const f=fixture();f.register(a);await f.advance(200);assert.equal(f.requests.length,1);assert.deepEqual(f.intervals,[60000]);
  await f.advance(3600000);assert.equal(f.requests.length,61);assert.equal(f.value.materials[a].reserved,5);f.close();
});
test('realtime/local/other-tab bursts coalesce and identical data retain the context and material identities',async()=>{
  const f=fixture();f.register(a);f.register(b);await f.advance(200);const previous=f.value,material=previous.materials[a];
  for(let n=0;n<20;n++){f.realtime('materiale');f.realtime('formate');f.emit(stockEvent);f.storage();}
  await f.advance(200);assert.equal(f.requests.length,2);assert.equal(f.value,previous);assert.equal(f.value.materials[a],material);f.close();
});
test('in-flight refreshes are serialized; a newer signal discards old output and triggers one follow-up',async()=>{
  const f=fixture();f.hold(true);f.register(a);await f.advance(200);assert.equal(f.requests.length,1);
  for(let n=0;n<20;n++)f.emit(stockEvent);f.requests[0].resolve(1);await f.pump();assert.equal(f.requests.length,2);assert.equal(f.value.materials[a],undefined);
  f.requests[1].resolve(7);await f.pump();assert.equal(f.value.materials[a].reserved,7);assert.equal(f.maxActive,1);f.close();
});
test('121 visible materials use three batches of at most 50 IDs and at most two concurrent requests',async()=>{
  const f=fixture();f.hold(true);for(let n=0;n<121;n++)f.register('m'+String(n).padStart(14,'0'));await f.advance(200);
  assert.equal(f.requests.length,2);f.requests[0].resolve();await f.pump();assert.equal(f.requests.length,3);f.requests[1].resolve();f.requests[2].resolve();await f.pump();
  assert.deepEqual(f.requests.map(request=>request.body.materialIds.length),[50,50,21]);assert.equal(f.maxActive,2);assert.equal(Object.keys(f.value.materials).length,121);f.close();
});
test('hidden/offline views make no requests and recover on return; cleanup unsubscribes only its own listeners',async()=>{
  const f=fixture();f.register(a);await f.advance(200);f.hidden(true);f.realtime('materiale');await f.advance(120000);assert.equal(f.requests.length,1);
  f.online(false);f.hidden(false);await f.advance(200);assert.equal(f.requests.length,1);f.online(true);await f.advance(200);assert.equal(f.requests.length,2);
  f.close();await f.pump();assert.deepEqual(f.stopped.sort(),['formate','materiale']);f.realtime('materiale');f.emit(stockEvent);await f.advance(60000);assert.equal(f.requests.length,2);
});
test('account changes hide old data immediately and reject late old-account responses, even if cancellation is ignored',async()=>{
  const f=fixture();f.hold(true);f.ignoreAbort();f.register(a);await f.advance(200);f.user(actorB);await f.pump();assert.deepEqual(plain(f.value.materials),{});
  await f.advance(200);assert.equal(f.requests.length,2);f.requests[0].resolve(99);await f.pump();assert.deepEqual(plain(f.value.materials),{});f.requests[1].resolve(3);await f.pump();
  assert.equal(f.value.materials[a].reserved,3);assert.equal(f.value.materials[a].nume,'Bearer token-'+actorB);f.close();
});
test('failed reads remain explicitly unverified, and a successful retry clears the error without inventing zero stock',async()=>{
  const f=fixture();f.register(a);await f.advance(200);const material=f.value.materials[a];f.fail('Nu ai acces');f.emit(stockEvent);await f.advance(200);
  assert.equal(f.value.error,'Nu ai acces');assert.equal(f.value.materials[a],material);f.value.refresh();await f.advance(200);assert.equal(f.value.error,'');assert.equal(f.value.materials[a],material);f.close();
});
test('unregistered and disabled consumers stop their work; duplicate registrations remain counted',async()=>{
  const f=fixture(),first=f.register(a),second=f.register(a);await f.advance(200);first();await f.pump();f.emit(stockEvent);await f.advance(200);assert.equal(f.requests.length,2);
  second();await f.pump();await f.advance(60000);assert.equal(f.requests.length,2);
  f.register(a);await f.advance(200);f.feature(false);await f.pump();assert.equal(f.value,null);await f.advance(60000);const count=f.requests.length;f.feature(true);await f.advance(200);assert.equal(f.requests.length,count+1);f.close();
});
test('order reservation views use the same minute fallback, ignore unrelated orders and refresh immediately after local signals',async()=>{
  const f=fixture('order');await f.advance(200);assert.equal(f.requests.length,1);const original=f.value.view;
  f.realtime('comenzi',{id:b});await f.advance(200);assert.equal(f.requests.length,1);
  f.emit(stockEvent);await f.advance(200);assert.equal(f.requests.length,2);assert.equal(f.value.view,original);
  await f.advance(60000);assert.equal(f.requests.length,3);f.order(b);await f.pump();assert.equal(f.value.view,null);await f.advance(200);assert(f.requests.at(-1).url.includes(b));f.user(actorB);await f.pump();assert.equal(f.value.view,null);f.close();
});
test('a reservation request with an owner cancellation signal still has a deadline and retains authenticated request semantics',async()=>{
  const f=fixture();f.hold(true);const controller=new AbortController();
  const pending=f.api.stockReservationsRequest({}, {action:'warehouse',materialIds:[a]},controller.signal);
  const rejected=assert.rejects(pending,error=>error.name==='TimeoutError');await f.advance(20001);await rejected;
  const request=f.requests[0];assert.equal(request.options.method,'POST');assert.equal(request.options.cache,'no-store');assert.equal(request.options.headers.Authorization,'Bearer token-'+actorA);assert.deepEqual(plain(request.body),{action:'warehouse',materialIds:[a]});assert(request.options.signal.aborted);f.close();
});
