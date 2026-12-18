import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
let clock = 0;
function load(file) {
  const compiled = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../lib/'+file+'.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { module: compiled, exports: compiled.exports, Date: { now: () => clock } });
  return compiled.exports;
}
const { createRefreshWork, mapBatches, shareViewMap, mergeViewBatch } = load('refreshWork');
const { createSessionRequest } = load('sessionRequest');
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
test('refresh storms produce one active request and one follow-up; superseded results cannot apply', async () => {
  const gates = [deferred(), deferred()], secondStarted=deferred(); let reads=0, applied=0;
  const runner=createRefreshWork(async current=>{const index=reads++;if(index===1)secondStarted.resolve();await gates[index].promise;if(current())applied++;});
  const running=runner.refresh();for(let i=0;i<50;i++)runner.refresh();assert.equal(reads,1);
  gates[0].resolve();await secondStarted.promise;assert.equal(reads,2);
  gates[1].resolve();await running;assert.equal(applied,1);runner.stop();await runner.refresh();assert.equal(reads,2);
});
test('disposed reads never publish data after a user, route or feature changes', async () => {
  const gate=deferred();let published=false;
  const runner=createRefreshWork(async current=>{await gate.promise;published=current();});
  const running=runner.refresh();runner.stop();gate.resolve();await running;assert.equal(published,false);
});
test('a rejected refresh can be retried without leaving a permanent pending request', async () => {
  let reads=0;const runner=createRefreshWork(async()=>{if(++reads===1)throw Error('Offline');});
  await assert.rejects(runner.refresh(),/Offline/);await runner.refresh();assert.equal(reads,2);
});
test('batch concurrency is bounded and returned values retain input order', async () => {
  let active=0, maximum=0;const values=Array.from({length:120},(_,i)=>i);
  const result=await mapBatches(values,25,async batch=>{active++;maximum=Math.max(maximum,active);await Promise.resolve();active--;return batch;});
  assert.deepEqual(Array.from(result),values);assert.equal(maximum,2);
  await assert.rejects(mapBatches(values,0,async batch=>batch),/Invalid/);
});
test('failed batches drain their active workers before returning an error', async () => {
  const gate=deferred();let settled=false, finished=false;
  const read=mapBatches([1,2,3],1,async batch=>{if(batch[0]===1)throw Error('Offline');await gate.promise;finished=true;return batch;});
  read.catch(()=>{settled=true});await Promise.resolve();await Promise.resolve();assert.equal(settled,false);
  gate.resolve();await assert.rejects(read,/Offline/);assert.equal(finished,true);
});
test('unchanged polls share object identity; changes and removals propagate',()=>{
  const previous={a:{progress:37},b:{progress:50}};
  assert.equal(shareViewMap(previous,structuredClone(previous)),previous);
  const changed=shareViewMap(previous,{a:{progress:37},b:{progress:100}});
  assert.equal(changed.a,previous.a);assert.notEqual(changed.b,previous.b);
  assert.equal(Object.keys(shareViewMap(previous,{a:{progress:37}})).length,1);
});
test('workflow memory stays bounded while retaining all active views and clearing omitted targets',()=>{
  const previous=Object.fromEntries(Array.from({length:220},(_,i)=>['old'+i,{progress:i}]));
  const next=mergeViewBatch(previous,['new','old219'],{new:{progress:10}},['new'],200);
  assert.equal(Object.keys(next).length,200);assert.equal(next.new.progress,10);assert(!next.old219);
  const active=Array.from({length:230},(_,i)=>'active'+i), values=Object.fromEntries(active.map(id=>[id,{progress:0}]));
  assert.equal(Object.keys(mergeViewBatch(next,active,values,active,200)).length,230);
});
test('permission requests share one in-flight call and expire after the short session cache window',async()=>{
  clock=0;let calls=0;const gate=deferred(),request=createSessionRequest();
  const load=async()=>{calls++;await gate.promise;return {calendar:'edit'};};
  const reads=Array.from({length:20},()=>request('user:token:roles',load));assert.equal(calls,1);gate.resolve();await Promise.all(reads);
  await request('user:token:roles',load);assert.equal(calls,1);
  clock=5001;await request('user:token:roles',load);assert.equal(calls,2);
});
test('a late response from another session cannot poison the current permission cache',async()=>{
  clock=0;const request=createSessionRequest(),old=deferred();let fresh=0;
  const a=request('userA:token1',()=>old.promise);await request('userB:token2',async()=>{fresh++;return 'view';});
  old.resolve('edit');await a;
  assert.equal(await request('userB:token2',async()=>{fresh++;return 'wrong';}),'view');assert.equal(fresh,1);
  await assert.rejects(request('userC',async()=>{throw Error('Offline')}),/Offline/);
  assert.equal(await request('userC',async()=>'none'),'none');
});
