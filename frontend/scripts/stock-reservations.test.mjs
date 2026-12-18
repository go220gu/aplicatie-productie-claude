import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { spawn, spawnSync } from 'node:child_process';
import * as crypto from 'node:crypto';
import ts from 'typescript';
import PocketBase, { BaseAuthStore } from 'pocketbase';

// Isolated local PocketBase only. Never read .env or connect to the hosted database.
const root = path.resolve(import.meta.dirname, '../..');
const directory = path.join(root, 'Test_Output', 'stock-reservations-' + Date.now());
fs.mkdirSync(directory, { recursive: true });
const binary = process.env.WORKFLOW_TEST_POCKETBASE_BINARY || path.join(root, 'Test_Output/pocketbase-0.40.6/pocketbase.exe');
const email = 'fixture@example.invalid', password = 'Fixture-Production-Confirmations-8203!';
const args = ['--dir', path.join(directory, 'pb_data'), '--hooksDir', path.join(directory, 'no_hooks')];
assert.equal(spawnSync(binary, ['superuser', 'upsert', email, password, ...args], { windowsHide: true }).status, 0);
const child = spawn(binary, ['serve', '--http=127.0.0.1:8203', ...args], { windowsHide: true, stdio: 'ignore' });
const admin = new PocketBase('http://127.0.0.1:8203'); admin.autoCancellation(false);
function load(file, imports = {}) {
  const module = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root, 'frontend/lib', file), 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText, { module, exports: module.exports, require: key => { if (key === './appFeaturesService') return load('server/appFeaturesService.ts', {'node:crypto':crypto,'../appFeatures':load('appFeatures.ts'),'./workflowIssuesService':base}); if (!(key in imports)) throw Error('Unexpected import '+key); return imports[key]; }, process, console, Buffer, structuredClone, Headers, Response, Request, AbortSignal, URL, fetch });
  return module.exports;
}
const common = load('productionConfirmations.ts');
const base = load('server/workflowIssuesService.ts', { pocketbase: PocketBase, 'node:crypto': crypto });
const operatorAccess=load('operatorProductionAccess.ts');
const taskModel=load('productionTaskTargets.ts');
const taskTargets=load('server/productionTaskTargets.ts',{'../productionTaskTargets':taskModel,'./workflowIssuesService':base});
const serviceModule = load('server/productionConfirmationsService.ts', { '../productionTaskTargets':taskModel,'./productionTaskTargets':taskTargets, '../operatorProductionAccess':operatorAccess, 'node:crypto': crypto, '../productionConfirmations': common, './workflowIssuesService': base });
const baseHttp = load('server/workflowIssuesHttp.ts', { pocketbase: { __esModule: true, default: PocketBase, BaseAuthStore }, 'node:crypto': crypto, './pocketbaseAdministrator': load('server/pocketbaseAdministrator.ts', {'node:crypto': crypto}), './workflowIssuesService': base });
const stockReceiptCommon=load('procurementReceipts.ts');
const stockReceiptModel=load('stockReservations.ts',{'./magazieFormate':load('magazieFormate.ts')});
const stockTransferModule=load('server/procurementStockTransfer.ts',{'node:crypto':crypto,'./workflowIssuesService':base,'../stockReservations':stockReceiptModel,'../procurementReceipts':stockReceiptCommon});
const receiptsModule=load('server/procurementReceiptsService.ts',{'./procurementStockTransfer':stockTransferModule,'node:crypto':crypto,'../procurementReceipts':load('procurementReceipts.ts'),'./workflowIssuesService':base});
const receiptsHttp=load('server/procurementReceiptsHttp.ts',{'./workflowIssuesHttp':baseHttp,'./workflowIssuesService':base,'./procurementReceiptsService':receiptsModule});
const receiptsModel=load('procurementReceipts.ts');
const http = load('server/productionConfirmationsHttp.ts', { './workflowIssuesHttp': baseHttp, './workflowIssuesService': base, './productionConfirmationsService': serviceModule });
const stockModel=load('stockReservations.ts',{'./magazieFormate':load('magazieFormate.ts')});
const stockService=load('server/stockReservationsService.ts',{'node:crypto':crypto,'./workflowIssuesService':base,'../procurementReceipts':receiptsModel,'../stockReservations':stockModel});
const stockHttp=load('server/stockReservationsHttp.ts',{'./workflowIssuesHttp':baseHttp,'./workflowIssuesService':base,'./stockReservationsService':stockService});
try {
  for (let i = 0; i < 50; i++) { try { await admin.health.check(); break; } catch { await new Promise(resolve => setTimeout(resolve, 100)); } }
  await admin.collection('_superusers').authWithPassword(email, password);
  await admin.settings.update({ batch: { enabled: true, maxRequests: 200, timeout: 10, maxBodySize: 8 * 1024 * 1024 } });
  let users; try { users = await admin.collections.getOne('users'); } catch { users = await admin.collections.create({ name: 'users', type: 'auth', passwordAuth: { enabled: true, identityFields: ['email'] }, fields: [{ name: 'name', type: 'text' }, { name: 'roluri', type: 'json' }] }); }
  if (!users.fields.some(field => field.name === 'roluri')) users = await admin.collections.update(users.id, { fields: [...users.fields, { name: 'roluri', type: 'json' }, ...users.fields.some(field => field.name === 'name') ? [] : [{ name: 'name', type: 'text' }]] });
  users=await admin.collections.update(users.id,{fields:[...users.fields,{name:'assigned_machines',type:'json'}]});
  const rule = '@request.auth.id!=""';
  const create = (name, fields) => admin.collections.create({ name, type: 'base', listRule: rule, viewRule: rule, createRule: null, updateRule: null, fields });
  const orders = await create('comenzi', ['titlu','manual_path','path_nas_print','descriere'].map(name => ({ name, type: 'text' })).concat(['status_flux','elemente_oferta','necesar_aprovizionare','tags_utilaje','planificare_resurse'].map(name => ({ name, type: 'json' }))));
  await create('calendar_entries',[{name:'group_id',type:'text'},{name:'text',type:'text'},{name:'notes',type:'text'},{name:'day',type:'text'},{name:'done',type:'bool'}]);
  const articles = await create('estimari_articole', [{ name: 'comanda_id', type: 'relation', collectionId: orders.id, maxSelect: 1 }, { name: 'nume', type: 'text' }, { name: 'tiraj', type: 'number' }, { name: 'descriere', type: 'text' }]);
  await create('estimari', [{ name: 'articol_id', type: 'relation', collectionId: articles.id, maxSelect: 1 }, { name: 'selectata', type: 'bool' }, { name: 'descriere_tehnica', type: 'text' }, ...['json_procese','json_materiale','json_ambalare'].map(name => ({ name, type: 'json' }))]);
  await create('role_permissions', [{ name: 'role_id', type: 'text' }, { name: 'role_name', type: 'text' }, { name: 'permissions', type: 'json' }]);
  const globalTags=await create('global_tags',[{name:'nume',type:'text'},{name:'tip',type:'text'},{name:'user_associated',type:'text'}]);
  await admin.collections.update(globalTags.id,{fields:[...globalTags.fields,{name:'linked_operators',type:'relation',collectionId:globalTags.id,maxSelect:10}]});
  const schema = JSON.parse(fs.readFileSync(path.join(root, 'pocketbase/workflow-issues/collection.json'), 'utf8').replace(/^\uFEFF/, ''));
  await admin.collections.create(schema.find(collection => collection.name === 'workflow_issue_commits'));
  await admin.collection('role_permissions').create({ role_id: 'sales', permissions: { fise_comanda: 'edit' } });
  await admin.collection('role_permissions').create({ role_id: 'observer', permissions: { fise_comanda: 'view' } });
  const person = async (name, roluri) => { const row = await admin.collection('users').create({ email: name+'@example.invalid', password, passwordConfirm: password, name, roluri }); const client = new PocketBase(admin.baseURL); client.autoCancellation(false); await client.collection('users').authWithPassword(row.email, password); return { id: row.id, client }; };
  const editor = await person('Editor', ['other', 'sales']), colleague = await person('Colleague', ['sales']), viewer = await person('Viewer', ['observer']), denied = await person('Denied', []);
  await admin.collections.update(orders.id,{fields:[...orders.fields,{name:'status',type:'text'},{name:'ibee_id',type:'text'}]});
  const materials=await create('materiale',[{name:'nume',type:'text'},{name:'unitate_masura',type:'text'},{name:'stoc_curent',type:'number'}]);
  await create('formate',[{name:'nume',type:'text'},{name:'material_id',type:'relation',collectionId:materials.id,maxSelect:1},{name:'stoc',type:'number'},{name:'factor_conversie',type:'number'}]);
  const mat=await admin.collection('materiale').create({nume:'Forex 5mm',unitate_masura:'mp',stoc_curent:20}),otherMat=await admin.collection('materiale').create({nume:'PVC 5mm',unitate_masura:'mp',stoc_curent:15});
  const format=await admin.collection('formate').create({nume:'2050 x 3050 mm',material_id:mat.id,factor_conversie:6.2525,stoc:3}),otherFormat=await admin.collection('formate').create({nume:'2050 x 3050',material_id:otherMat.id,factor_conversie:6.2525,stoc:4});
  await admin.collection('role_permissions').create({role_id:'warehouse',permissions:{magazie:'edit'}});await admin.collection('role_permissions').create({role_id:'warehouse-view',permissions:{magazie:'view'}});
  const warehouse=await person('Warehouse',['warehouse']),warehouseReader=await person('WarehouseReader',['warehouse-view']);
  const row={id:'material-row-1',nume:'Forex 5mm',format:'2050 x 3050',cantitate:5,status:'necomandat'},baseRow={id:'base-row',nume:'Forex 5mm',format:'mp',cantitate:10,status:'necomandat'};
  const order=await admin.collection('comenzi').create({titlu:'Order A',necesar_aprovizionare:[row,baseRow]}),orderB=await admin.collection('comenzi').create({titlu:'Order B',necesar_aprovizionare:[row]});
  const service=new stockService.StockReservationsService(admin);
  let nonce=0;const op=()=>String(++nonce).padStart(15,'0');
  const reserve=(orderId,row,materialId=mat.id,formatId=format.id,quantity=1,revision=0)=>({action:'reserve',orderId,rowId:row.id,rowSignature:receiptsModel.procurementRowSignature(row),materialId,formatId,sourceSignature:JSON.stringify([materialId,'mp',formatId,formatId?(formatId===format.id?format.nume:otherFormat.nume):'Vrac (mp)',formatId?6.2525:1]),quantity,revision,operationId:op()});
  const release=(allocation,quantity=allocation.quantity)=>({action:'release',allocationId:allocation.id,revision:allocation.revision,quantity,operationId:op(),reason:'Manual release'});
  assert.equal((await service.readOrder(viewer,order.id)).canEdit,false);await assert.rejects(service.readOrder(denied,order.id),e=>e.status===403);await assert.rejects(service.warehouse(editor,{materialIds:[mat.id]}),e=>e.status===403);
  await assert.rejects(service.change(viewer,reserve(order.id,row)),e=>e.status===403);await assert.rejects(editor.client.collection('workflow_issue_commits').getFullList());
  const request=reserve(order.id,row,mat.id,format.id,2);await service.change(editor,{...request,actorId:denied.id,actorName:'FORGED'});await service.change(editor,request);
  let view=await service.readOrder(editor,order.id,row.id),allocation=view.states[row.id];assert.equal(allocation.quantity,2);assert.equal(stockModel.reservedForRow(allocation),2);assert.equal(view.history.length,1);assert.equal(view.history[0].actorId,editor.id);assert.equal(view.history[0].actorName,'Editor');
  let stock=(await service.readMaterial(warehouse,mat.id)).material;assert.equal(stock.sources.find(source=>source.id===format.id).available,1);assert.equal(stock.reserved,12.505);assert.equal(stock.physical,38.7575);assert.equal(stock.available,26.2525);
  assert.equal((await service.readMaterial(viewer,mat.id)).allocations.length,0,'Order viewers cannot enumerate other orders through stock catalog');
  await assert.rejects(service.change(editor,{...request,quantity:3}),e=>e.status===409,'Operation id cannot change payload');
  const race=await Promise.allSettled([service.change(editor,reserve(orderB.id,row)),service.change(colleague,reserve(order.id,row,mat.id,format.id,1,allocation.revision))]);
  assert.equal(race.filter(item=>item.status==='fulfilled').length,1,'Two orders cannot both claim the last stock sheet');assert.equal(race.find(item=>item.status==='rejected').reason.status,409);
  stock=(await service.readMaterial(warehouse,mat.id)).material;assert.equal(stock.sources.find(source=>source.id===format.id).reserved,3);assert.equal(stock.sources.find(source=>source.id===format.id).available,0);
  view=await service.readOrder(editor,order.id,row.id);allocation=view.states[row.id];await assert.rejects(service.change(warehouseReader,release(allocation,1)),e=>e.status===403);
  await service.change(warehouse,release(allocation,1));view=await service.readOrder(editor,order.id,row.id);assert.equal(view.history[0].delta,-1);assert.equal(view.history[0].actorId,warehouse.id);assert.equal(view.states[row.id].quantity,allocation.quantity-1);
  await assert.rejects(service.change(editor,reserve(order.id,row,mat.id,otherFormat.id,1,view.states[row.id].revision)),e=>e.status===400,'A supported/shared template from another material is never physical stock');
  const baseRequest=reserve(order.id,baseRow,mat.id,'',5);await service.change(editor,baseRequest);let baseState=(await service.readOrder(editor,order.id)).states[baseRow.id];assert.equal(stockModel.reservedForRow(baseState),5);
  await admin.collection('materiale').update(mat.id,{stoc_curent:2});stock=(await service.readMaterial(warehouse,mat.id)).material;assert.equal(stock.sources.find(source=>source.id==='').available,-3,'Lower physical stock shows a deficit instead of silently releasing holds');
  await assert.rejects(service.change(editor,reserve(order.id,baseRow,mat.id,'',1,baseState.revision)),e=>e.status===409);await service.change(editor,release(baseState));
  baseState=(await service.readOrder(editor,order.id)).states[baseRow.id];await service.change(editor,reserve(order.id,baseRow,otherMat.id,otherFormat.id,1,baseState.revision));baseState=(await service.readOrder(editor,order.id)).states[baseRow.id];assert.equal(stockModel.reservedForRow(baseState),6.2525,'Source sheet maps explicitly to base-unit requirement');
  await assert.rejects(service.change(editor,reserve(order.id,{...row,format:'500 x 500'},mat.id,format.id)),e=>e.status===409,'Unsaved source row cannot be allocated');
  const incompatible={...row,id:'other-size',format:'500 x 500'};await admin.collection('comenzi').update(order.id,{necesar_aprovizionare:[row,baseRow,incompatible]});await assert.rejects(service.change(editor,reserve(order.id,incompatible,otherMat.id,otherFormat.id)),e=>e.status===400,'Different physical dimensions are not converted as if they were interchangeable');
  await admin.collection('materiale').update(otherMat.id,{unitate_masura:'kg'});view=await service.readOrder(editor,order.id);assert(view.states[baseRow.id].outdated);await assert.rejects(service.change(editor,reserve(order.id,baseRow,otherMat.id,otherFormat.id,1,baseState.revision)),e=>e.status===400||e.status===409);await service.change(editor,release(view.states[baseRow.id]));
  await admin.collection('materiale').update(otherMat.id,{unitate_masura:'mp'});
  // Two empty allocations rebound across different materials must also serialize on the allocation.
  baseState=(await service.readOrder(editor,order.id)).states[baseRow.id];
  const rebound=await Promise.allSettled([service.change(editor,reserve(order.id,baseRow,mat.id,'',1,baseState.revision)),service.change(colleague,reserve(order.id,baseRow,otherMat.id,'',1,baseState.revision))]);assert.equal(rebound.filter(item=>item.status==='fulfilled').length,1);assert.equal(rebound.find(item=>item.status==='rejected').reason.status,409);
  const snapshot=await admin.collection('comenzi').getOne(order.id);await admin.collection('comenzi').update(order.id,{necesar_aprovizionare:snapshot.necesar_aprovizionare.map(item=>({...item,furnizor:'Draft edit'}))});assert((await service.readOrder(editor,order.id)).states[baseRow.id].quantity>0,'Draft saves cannot erase the private allocation');
  // Deleted stock source still holds its reservation; warehouse can explicitly release it.
  view=await service.readOrder(editor,order.id);allocation=view.states[row.id];if(allocation.quantity>0){await admin.collection('formate').delete(format.id);stock=(await service.readMaterial(warehouse,mat.id)).material;assert(stock.incomplete);assert(stock.sources.some(source=>source.id===format.id&&source.available<0));await service.change(warehouse,release(allocation));}
  const atomicRow={id:'atomic',nume:'PVC',format:'mp',cantitate:1};const atomicOrder=await admin.collection('comenzi').create({titlu:'Atomic',necesar_aprovizionare:[atomicRow]});const atomic=reserve(atomicOrder.id,atomicRow,otherMat.id,'');
  await admin.settings.update({batch:{enabled:true,maxRequests:4,timeout:10,maxBodySize:8*1024*1024}});await assert.rejects(service.change(editor,atomic));assert.equal(Object.keys((await service.readOrder(editor,atomicOrder.id)).states).length,0);await admin.settings.update({batch:{enabled:true,maxRequests:200,timeout:10,maxBodySize:8*1024*1024}});await service.change(editor,atomic);
  await admin.collection('comenzi').delete(atomicOrder.id);const orphan=(await service.readMaterial(warehouse,otherMat.id)).allocations.find(item=>item.orderId===atomicOrder.id);await service.change(warehouse,release(orphan));
  assert((await admin.collection('workflow_issue_commits').getFullList()).every(record=>Buffer.byteLength(JSON.stringify(record.cursor||{}))<=2048));
  process.env.POCKETBASE_URL=admin.baseURL;process.env.POCKETBASE_ADMIN_EMAIL=email;process.env.POCKETBASE_ADMIN_PASSWORD=password;
  const handlers=stockHttp.createStockReservationsHandlers(),url='http://fixture.invalid/api/stock-reservations',headers={authorization:'Bearer '+editor.client.authStore.token,'content-type':'application/json'};
  assert.equal((await handlers.GET(new Request(url+'?mode=order&id='+order.id))).status,401);assert.equal((await handlers.GET(new Request(url+'?mode=order&id='+order.id,{headers}))).status,200);assert.equal((await handlers.POST(new Request(url,{method:'POST',headers:{...headers,origin:'https://other.invalid'},body:'{}'}))).status,403);assert.equal((await handlers.POST(new Request(url,{method:'POST',headers,body:JSON.stringify({huge:'x'.repeat(65536)})}))).status,413);
  const actual=await admin.collection('materiale').getOne(mat.id);assert.equal(actual.stoc_curent,2,'Reservations never mutate physical stock');
  console.log('Stock reservations passed against isolated PocketBase 0.40.6: source ownership, partial coverage, units, per-material and cross-material concurrency, idempotency, release/audit, stale identity, stock deficits, deleted sources/orders, atomic rollback, draft isolation, permissions and HTTP validation. No production access.');
} catch(error){console.error('Stock reservations test failed:',error.message,JSON.stringify(error.response||{}));process.exitCode=1;} finally{child.kill();}
