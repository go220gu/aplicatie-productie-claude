import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
function load(file,imports={}){
  const compiledModule={exports:{}};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../'+file,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,{module:compiledModule,exports:compiledModule.exports,require:n=>{assert(n in imports,n);return imports[n];},Date,URLSearchParams,Uint8Array,crypto:globalThis.crypto});return compiledModule.exports;
}
const week=load('lib/calendarWeek.ts'), windows=load('lib/calendarWindows.ts',{'@/lib/calendarWeek':week});
test('interrupted pins and swaps never allocate thousands of empty rows', () => {
  const rows = week.calendarVisibleSlots([{slot:0},{slot:9200},{slot:9999},{slot:9200}],8);
  assert.ok(rows.length < 30);
  assert.deepEqual([...rows.slice(-2)], [9200,9999]);
  assert.deepEqual([...week.calendarVisibleSlots([{slot:2}], 6)], [0,1,2,3,4,5]);
});

test('pin moves the occupant first and keeps existing pins and grouped days aligned', () => {
  const a = {id:'a', day:'mon', slot:4, group_id:'group'};
  const b = {...a, id:'b', day:'tue', slot:1};
  const rows = [a,b,{id:'fixed',day:'mon',slot:0,pinned:true},{id:'other',day:'mon',slot:1}];
  const moves = week.calendarPinMoves(a,rows);
  assert.deepEqual(JSON.parse(JSON.stringify(moves)), [
    {id:'other',slot:2},{id:'a',slot:1,pinned:true},{id:'b',slot:1,pinned:true},
  ]);
  for (const move of moves) {
    const row = rows.find(r => r.id === move.id);
    assert.ok(!rows.some(r => r !== row && r.day === row.day && r.slot === move.slot));
    Object.assign(row,move);
  }
  assert.throws(() => week.calendarPinMoves(a,[a,{...b,day:a.day}]));
});
const base={id:'source',day:'2026-10-19',slot:1,comanda:'order-a',text:'Text',notes:'Multiline\nnotes',color:'montaj',pinned:true,done:true,group_id:'linked-group'};
const payload=()=>({version:1,origin:'https://app.example',userId:'user',transferId:'abcdefghijklmno',entryId:'source',sourceDay:base.day,sourceSlot:1,clone:false,startedAt:Date.now()});
function fixture(extra=[],options={}){
  const db=new Map([base,...extra].map(r=>[r.id,structuredClone(r)])),writes=[];
  const api={async getOne(id){if(!db.has(id))throw Object.assign(Error('Missing'),{status:404});return structuredClone(db.get(id));},async getFullList({filter}){const day=filter.match(/day="([^"]+)"/)[1];return [...db.values()].filter(r=>r.day===day&&!r.group_id?.startsWith('machine-task:')).map(r=>structuredClone(r));},async update(id,data){if(options.failMove&&id==='source')throw Error('Offline');if(options.failCompaction&&id==='below')throw Error('Denied');writes.push({id,data});Object.assign(db.get(id),data);if(options.lostMoveReply&&id==='source')throw Error('Timeout');return structuredClone(db.get(id));},async create(data){if(options.failClone)throw Error('Offline');if(db.has(data.id))throw Error('Duplicate');writes.push({id:data.id,data});db.set(data.id,{...data,comanda:data.comanda||''});if(options.lostCloneReply)throw Error('Timeout');return structuredClone(data);}};
  const client={authStore:{record:{id:'user'}},collection:name=>{assert.equal(name,'calendar_entries');return api;}};
  const {transferCalendarEntry}=load('lib/calendarWindowTransfer.ts',{'./pocketbase':{default:client},'./calendarWeek':week,'./calendarWindows':windows});
  return {db,writes,transfer:(change={})=>transferCalendarEntry({payload:payload(),day:'2026-10-26',slot:0,clone:false,userId:'user',canEdit:true,...change}),client};
}
test('detached window URL preserves the local Monday across year and DST boundaries',()=>{
  for(const [date,monday]of[['2026-10-25','2026-10-19'],['2027-01-01','2026-12-28'],['2026-03-29','2026-03-23']]){
    assert.equal(windows.calendarWindowUrl(new Date(date+'T12:00:00')),`/calendar?week=${monday}&detached=1`);
    assert.equal(week.toLocalDateStr(windows.calendarWindowView(`?week=${date}&detached=1`).week),monday);
  }
  assert.equal(windows.calendarWindowView('?week=2026-02-31&detached=1').week,null);
  assert.equal(windows.calendarWindowView('?week=2026-10-19').detached,false);
});
test('native drag envelope rejects foreign users/origins, stale data and malformed positions',()=>{
  const p=payload(),read=raw=>windows.readCalendarWindowDrag(JSON.stringify(raw),'user','https://app.example');
  assert(read(p));
  for(const changes of[{userId:'other'},{origin:'http://localhost:3000'},{sourceDay:'2026-02-31'},{sourceSlot:-1},{sourceSlot:1.2},{transferId:'../bad'},{entryId:3},{clone:'yes'},{startedAt:Date.now()-700000},{startedAt:Date.now()+20000},{version:2}])assert.equal(read({...p,...changes}),null);
  assert.equal(windows.readCalendarWindowDrag('not json','user','https://app.example'),null);
  assert(/^[a-z0-9]{15}$/.test(windows.calendarTransferId()));
});
test('a foreign page cannot forge a calendar drop by copying origin and user fields',()=>{
  const values=new Map(),storage={setItem:(key,value)=>values.set(key,value),getItem:key=>values.get(key)||null},p=payload(),raw=JSON.stringify(p);
  assert.equal(windows.readTrustedCalendarWindowDrag(raw,'user','https://app.example',storage),null);
  assert(windows.registerCalendarWindowDrag(p,storage));assert(windows.readTrustedCalendarWindowDrag(raw,'user','https://app.example',storage));
  assert.equal(windows.readTrustedCalendarWindowDrag(JSON.stringify({...p,entryId:'other'}),'user','https://app.example',storage),null);
  assert.equal(windows.registerCalendarWindowDrag(p,{setItem:()=>{throw Error('Blocked')}}),false);
});
test('moving between unloaded weeks retains the same record and all card metadata',async()=>{
  const f=fixture([{id:'above',day:base.day,slot:0},{id:'below',day:base.day,slot:2}]);await f.transfer();
  assert.deepEqual(f.db.get('source'),{...base,day:'2026-10-26',slot:0});assert.equal(f.db.get('below').slot,1);assert.equal(f.db.get('above').slot,0);assert.equal(f.db.size,3);
});
test('occupied target slots and machine task slots never overwrite or delete another card',async()=>{
  const busy={id:'busy',day:'2026-10-26',slot:0,text:'Keep me'}, machine={id:'machine',day:'2026-10-26',slot:1,group_id:'machine-task:cnc'};
  const f=fixture([busy,machine]);const result=await f.transfer();assert.equal(result.slot,1);assert.deepEqual(f.db.get('busy'),busy);assert.deepEqual(f.db.get('machine'),machine);
});
test('failed move leaves source, target and following rows untouched',async()=>{
  const f=fixture([{id:'below',day:base.day,slot:2}],{failMove:true});await assert.rejects(f.transfer(),/Offline/);assert.deepEqual(f.db.get('source'),base);assert.equal(f.db.get('below').slot,2);assert.equal(f.writes.length,0);
});
test('Shift clone preserves source, status, notes, color and grouping without compacting it',async()=>{
  const f=fixture([{id:'below',day:base.day,slot:2}]);await f.transfer({clone:true});assert.deepEqual(f.db.get('source'),base);assert.equal(f.db.get('below').slot,2);const clone=f.db.get('abcdefghijklmno');for(const key of['notes','color','pinned','done','group_id','comanda'])assert.equal(clone[key],base[key]);
});
test('Shift at drag start also clones when the other window has no keyboard state',async()=>{
  const f=fixture();await f.transfer({payload:{...payload(),clone:true}});assert.equal(f.db.size,2);assert.equal(f.db.get('source').day,base.day);
});
test('failed clone never deletes an occupant or changes the source',async()=>{
  const f=fixture([{id:'busy',day:'2026-10-26',slot:0}],{failClone:true});await assert.rejects(f.transfer({clone:true}),/Offline/);assert.equal(f.writes.length,0);assert.deepEqual(f.db.get('source'),base);
});
test('a lost clone response and a repeated drop reuse the same record ID',async()=>{
  const f=fixture([],{lostCloneReply:true});await f.transfer({clone:true});await f.transfer({clone:true});assert.equal(f.db.size,2);assert.equal(f.writes.length,1);
});
test('free-text cards clone and retry with PocketBase empty relation normalization',async()=>{
  const f=fixture([{...base,comanda:''}]);await f.transfer({clone:true});await f.transfer({clone:true});assert.equal(f.db.size,2);assert.equal(f.db.get('abcdefghijklmno').text,base.text);
});
test('a lost move response is recovered without moving the source a second time',async()=>{
  const f=fixture([],{lostMoveReply:true});assert.equal((await f.transfer()).changed,true);assert.equal(f.writes.length,1);
});
test('stale coordinates, deleted sources and machine-only records are rejected before writing',async()=>{
  for(const change of[{day:'2026-10-20'},{slot:5},{group_id:'machine-task:cnc'}]){const f=fixture([{...base,...change}]);await assert.rejects(f.transfer());assert.equal(f.writes.length,0);}
  const f=fixture();f.db.delete('source');await assert.rejects(f.transfer());assert.equal(f.writes.length,0);
});
test('the source is read fresh so a recent text edit survives transfer',async()=>{
  const f=fixture([{...base,notes:'New instructions',color:'red'}]);await f.transfer({clone:true});assert.equal(f.db.get('abcdefghijklmno').notes,'New instructions');assert.equal(f.db.get('abcdefghijklmno').color,'red');
});
test('read-only, foreign-user and invalid destination requests perform no writes',async()=>{
  for(const change of[{canEdit:false},{userId:'other'},{day:'2026-02-31'},{slot:-1},{slot:NaN}]){const f=fixture();await assert.rejects(f.transfer(change));assert.equal(f.writes.length,0);}
});
test('a committed move remains successful when secondary source compaction fails',async()=>{
  const f=fixture([{id:'below',day:base.day,slot:2}],{failCompaction:true}),result=await f.transfer();assert(result.warning);assert.equal(f.db.get('source').day,'2026-10-26');assert.equal(f.db.get('below').slot,2);
});
test('transfer to and from the waiting shelf uses the same safe persistence',async()=>{
  const f=fixture();await f.transfer({day:week.CALENDAR_SHELF_DAY});assert.equal(f.db.get('source').day,week.CALENDAR_SHELF_DAY);
  await f.transfer({payload:{...payload(),sourceDay:week.CALENDAR_SHELF_DAY,sourceSlot:0}});assert.equal(f.db.get('source').day,'2026-10-26');
});

function pageLoaderFactory(){
  const source=ts.createSourceFile('page.tsx',fs.readFileSync(new URL('../app/calendar/page.tsx',import.meta.url),'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
  const declarations=[];
  function visit(node){if(ts.isVariableDeclaration(node)&&['loadEntries','reloadEntriesSilent'].includes(node.name.getText(source)))declarations.push('const '+node.getText(source)+';');ts.forEachChild(node,visit);}visit(source);
  assert.equal(declarations.length,2);
  const calls=[],state={entries:[],loading:false,error:'',notifications:0},loadVersion={current:0};
  const compiledModule={exports:{}};
  const code=`exports.factory=(rangeKeys)=>{${declarations.join('\n')}return{loadEntries,reloadEntriesSilent};}`;
  vm.runInNewContext(ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,{
    exports:compiledModule.exports,useCallback:fn=>fn,loadVersion,AbortController,entryRead:{current:null},user:{id:'user'},calendarPerm:'edit',calendarEntriesLoadFilter:week.calendarEntriesLoadFilter,
    mapPbCalendarRows:week.mapPbCalendarRows,
    pb:{collection:()=>({getFullList:({signal})=>new Promise((resolve,reject)=>calls.push({resolve,reject,signal}))})},
    setEntries:rows=>state.entries=rows,setLoading:value=>state.loading=value,setLoadError:value=>state.error=value,notifyCalendarRef:{current:()=>state.notifications++},console:{error(){}},
  });
  return {factory:compiledModule.exports.factory,calls,state};
}
test('a slower old-week response cannot replace a newer week or broadcast stale data',async()=>{
  const f=pageLoaderFactory(),a=f.factory(['2026-10-19','2026-10-25']).loadEntries(),b=f.factory(['2026-10-26','2026-11-01']).loadEntries();
  assert.equal(f.calls[0].signal.aborted,true);
  assert.equal(f.calls[1].signal.aborted,false);
  f.calls[1].resolve([{id:'new',day:'2026-10-26',slot:0}]);await b;f.calls[0].resolve([{id:'old',day:'2026-10-19',slot:0}]);await a;
  assert.equal(f.state.entries[0].id,'new');assert.equal(f.state.notifications,1);assert.equal(f.state.loading,false);
});
test('incoming window refresh ends an initial spinner without broadcasting a refresh loop',async()=>{
  const f=pageLoaderFactory(),loader=f.factory(['2026-10-19','2026-10-25']),a=loader.loadEntries(),b=loader.reloadEntriesSilent();
  f.calls[1].resolve([{id:'fresh',day:'2026-10-19',slot:0}]);await b;f.calls[0].resolve([{id:'old',day:'2026-10-19',slot:0}]);await a;
  assert.equal(f.state.entries[0].id,'fresh');assert.equal(f.state.loading,false);assert.equal(f.state.notifications,0);
});
test('failed background refresh keeps last good entries and displays a network warning',async()=>{
  const f=pageLoaderFactory(),loader=f.factory(['2026-10-19','2026-10-25']),a=loader.loadEntries();f.calls[0].resolve([{id:'keep',day:'2026-10-19',slot:0}]);await a;
  const b=loader.reloadEntriesSilent();f.calls[1].reject(Error('Offline'));await b;assert.equal(f.state.entries[0].id,'keep');assert(f.state.error.includes('Offline'));assert.equal(f.state.loading,false);
});
