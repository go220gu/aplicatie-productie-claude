import type PocketBase from 'pocketbase';
import { createHash } from 'node:crypto';
import { WorkflowIssueError } from './workflowIssuesService';
import { mobileProcurementAccess, procurementRows, type WarehouseActor } from './mobileProcurementService';
import { invoiceRowKey, type InvoiceLinks, type ExistingInvoice } from '../mobileProcurement';
import { ensureProcurementInvoiceSchema } from './procurementInvoiceSchema';
const idValid = (id: unknown): id is string => typeof id === 'string' && /^[a-z0-9]{15}$/.test(id);
const canonicalLinks = (value: InvoiceLinks): InvoiceLinks => [...new Map(value.map(link => [invoiceRowKey(link.orderId, link.rowId), {orderId:link.orderId,rowId:link.rowId}])).values()].sort((a,b) => invoiceRowKey(a.orderId,a.rowId).localeCompare(invoiceRowKey(b.orderId,b.rowId)));
const includesLinks = (existing: InvoiceLinks, expected: InvoiceLinks) => Array.isArray(existing) && expected.every(link => existing.some(item => item.orderId === link.orderId && item.rowId === link.rowId));
export async function invoiceAccess(admin: PocketBase, actor: WarehouseActor, links: InvoiceLinks, write = false) {
  const access = await mobileProcurementAccess(admin, actor);
  if (!access.provisionView || write && !access.provisionEdit) throw new WorkflowIssueError('Nu ai acces la facturile de aprovizionare.', 403);
  if (!Array.isArray(links) || !links.length || links.length > 100 || links.some(link => !idValid(link.orderId) || typeof link.rowId !== 'string' || !link.rowId || link.rowId.length > 100)) throw new WorkflowIssueError('Selecție de materiale invalidă.');
  const orders = new Map<string, ReturnType<typeof procurementRows>>();
  for (const id of new Set(links.map(link => link.orderId))) { const order = await actor.client!.collection('comenzi').getOne(id, { fields: 'id,necesar_aprovizionare', requestKey: null }); orders.set(id, procurementRows(order.necesar_aprovizionare)); }
  if (links.some(link => !orders.get(link.orderId)?.some(row => row.id === link.rowId))) throw new WorkflowIssueError('Un material a fost șters sau modificat. Reîncarcă selecția.', 409);
}
export async function listProcurementInvoices(admin: PocketBase, actor: WarehouseActor, orderId: string) {
  if (!idValid(orderId)) throw new WorkflowIssueError('Comandă invalidă.');
  const access = await mobileProcurementAccess(admin, actor);
  if (!access.provisionView) throw new WorkflowIssueError('Nu ai acces la facturi.', 403);
  const order = await actor.client!.collection('comenzi').getOne(orderId, { fields: 'id,necesar_aprovizionare', requestKey: null });
  await ensureProcurementInvoiceSchema(admin);
  const rows = procurementRows(order.necesar_aprovizionare), records = await admin.collection('procurement_invoices').getFullList({ filter: admin.filter('links~{:id}', { id: orderId }), fields: 'id,links,created', requestKey: null });
  return Object.fromEntries(rows.map(row => [row.id, records.filter(record => Array.isArray(record.links) && record.links.some(link => invoiceRowKey(link.orderId, link.rowId) === invoiceRowKey(orderId, row.id))).map(record => ({ id: record.id, created: record.created }))]));
}
export async function saveProcurementInvoice(admin: PocketBase, actor: WarehouseActor, links: InvoiceLinks, file: Blob, operationId: string, details: Record<string, unknown> = {}) {
  // Factura pozată la recepție poate fi legată de materiale mai târziu.
  if (links.length) await invoiceAccess(admin, actor, links, true);
  else if (!(await mobileProcurementAccess(admin, actor)).provisionEdit) throw new WorkflowIssueError('Ai nevoie de drept de editare în aprovizionare.', 403);
  const metadata = invoiceDetails(details);
  await ensureProcurementInvoiceSchema(admin);
  if (!idValid(operationId) || file.size > 2500000 || !file.size || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new WorkflowIssueError('Folosește o imagine JPEG, PNG sau WebP de cel mult 2,5 MB.');
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const valid = file.type === 'image/jpeg' ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 : file.type === 'image/png' ? [137,80,78,71,13,10,26,10].every((byte, i) => bytes[i] === byte) : String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP';
  if (!valid) throw new WorkflowIssueError('Fișierul nu este o imagine validă.');
  const canonical = (value: InvoiceLinks) => JSON.stringify(canonicalLinks(value));
  try { const previous = await admin.collection('procurement_invoices').getOne(operationId); if (previous.actor !== actor.id || !includesLinks(previous.links, links)) throw new WorkflowIssueError('Identificator de factură deja folosit.',409); return { id: previous.id }; }
  catch (error) { if (Number((error as {status?:number}).status) !== 404) throw error; }
  const form = new FormData(); form.set('id', operationId); form.set('actor', actor.id); form.set('links', canonical(links)); for (const [key, value] of Object.entries(metadata)) form.set(key, String(value)); form.set('image', file, file.type === 'image/png' ? 'factura.png' : file.type === 'image/webp' ? 'factura.webp' : 'factura.jpg');
  try { const record = await admin.collection('procurement_invoices').create(form); return { id: record.id }; }
  catch (error) { try { const previous = await admin.collection('procurement_invoices').getOne(operationId); if (previous.actor === actor.id && includesLinks(previous.links, links)) return { id: previous.id }; } catch { /* Report original failure. */ } throw error; }
}

/** Datele completate de om pe factura pozată; imaginea și legăturile se schimbă separat. */
function invoiceDetails(value: Record<string, unknown>) {
  const result: Record<string, string | number | boolean> = {}, text = (key: string, max: number) => { if (value[key] === undefined) return; const v = String(value[key] ?? '').trim(); if (v.length > max) throw new WorkflowIssueError('Un câmp al facturii este prea lung.'); result[key] = v; };
  text('furnizor', 200); text('numar', 80); text('nota', 1000); text('data', 10); text('moneda', 3);
  if (result.data && !/^\d{4}-\d{2}-\d{2}$/.test(String(result.data))) throw new WorkflowIssueError('Data facturii este invalidă.');
  if (result.moneda && !['RON', 'EUR'].includes(String(result.moneda))) throw new WorkflowIssueError('Moneda facturii este invalidă.');
  if (value.valoare !== undefined) { const n = String(value.valoare).trim() ? Number(String(value.valoare).trim().replace(',', '.')) : 0; if (!Number.isFinite(n) || n < 0 || n > 1e10) throw new WorkflowIssueError('Valoarea facturii este invalidă.'); result.valoare = n; }
  if (value.verificata !== undefined) result.verificata = value.verificata === true || value.verificata === 'true';
  return result;
}
const invoiceFields = (r: Record<string, unknown>) => ({ furnizor: String(r.furnizor || ''), numar: String(r.numar || ''), data: String(r.data || ''), valoare: Number(r.valoare) || 0, moneda: String(r.moneda || ''), nota: String(r.nota || ''), verificata: !!r.verificata });
export async function updateProcurementInvoice(admin: PocketBase, actor: WarehouseActor, id: string, details: Record<string, unknown>) {
  if (!idValid(id)) throw new WorkflowIssueError('Factură invalidă.');
  if (!(await mobileProcurementAccess(admin, actor)).provisionEdit) throw new WorkflowIssueError('Ai nevoie de drept de editare în aprovizionare.', 403);
  const values = invoiceDetails(details), record = await admin.collection('procurement_invoices').getOne(id, { requestKey: null }).catch(error => { if (Number(error.status) === 404) throw new WorkflowIssueError('Factura nu mai există. Reîncarcă lista.', 404); throw error; });
  for (const orderId of new Set(((record.links || []) as InvoiceLinks).map(link => link.orderId))) { try { await actor.client!.collection('comenzi').getOne(orderId, { fields: 'id', requestKey: null }); } catch { throw new WorkflowIssueError('Nu ai acces la toate comenzile acestei facturi.', 403); } }
  return invoiceFields(await admin.collection('procurement_invoices').update(id, values, { requestKey: null }));
}
export async function availableProcurementInvoices(admin: PocketBase, actor: WarehouseActor, page: number, search: string, state = '') {
  const access = await mobileProcurementAccess(admin, actor);
  if (!(state ? access.provisionView : access.provisionEdit)) throw new WorkflowIssueError('Ai nevoie de drept de editare în aprovizionare.',403);
  await ensureProcurementInvoiceSchema(admin);
  if (!Number.isInteger(page) || page < 1 || page > 10000 || search.length > 120) throw new WorkflowIssueError('Căutare invalidă.');
  let filter = 'image!=""';
  if (search.trim()) {
    const matches = await actor.client!.collection('comenzi').getList(1,100,{filter:admin.filter('ibee_id~{:q} || numar~{:q} || client~{:q} || titlu~{:q} || necesar_aprovizionare~{:q}',{q:search.trim()}),fields:'id',sort:'-updated',requestKey:null});
    filter += ' && ('+[admin.filter('furnizor~{:q} || numar~{:q} || nota~{:q}',{q:search.trim()}),...matches.items.map(order => admin.filter('links~{:id}',{id:order.id}))].join(' || ')+')';
  }
  if (state === 'noi') filter += ' && verificata=false'; else if (state === 'verificate') filter += ' && verificata=true';
  const records = await admin.collection('procurement_invoices').getList(page,20,{filter,sort:'-created,-id',fields:'id,links,created,furnizor,numar,data,valoare,moneda,nota,verificata',requestKey:null});
  const ids = [...new Set(records.items.flatMap(record => Array.isArray(record.links) ? (record.links as InvoiceLinks).map(link => link.orderId).filter(idValid) : []))];
  const orders = new Map<string,{label:string;rows:ReturnType<typeof procurementRows>}>();
  for (let index=0;index<ids.length;index+=60) {
    const batch = await actor.client!.collection('comenzi').getList(1,60,{filter:ids.slice(index,index+60).map(id => `id="${id}"`).join(' || '),fields:'id,ibee_id,numar,client,titlu,necesar_aprovizionare',requestKey:null});
    for (const order of batch.items) orders.set(order.id,{label:[order.ibee_id||order.numar||'',order.client,order.titlu].filter(Boolean).join(' · '),rows:procurementRows(order.necesar_aprovizionare)});
  }
  const items: ExistingInvoice[] = [];
  for (const record of records.items) {
    const links = record.links as InvoiceLinks;
    if (links && !Array.isArray(links) || (links||[]).some(link => !orders.has(link.orderId))) continue;
    items.push({...invoiceFields(record),id:record.id,created:record.created,linkedCount:(links||[]).length,orders:[...new Set((links||[]).map(link => orders.get(link.orderId)!.label))],materials:[...new Set((links||[]).map(link => orders.get(link.orderId)!.rows.find(row=>row.id===link.rowId)?.nume || 'Material indisponibil'))]});
  }
  return {items,hasMore:page<records.totalPages};
}

export async function linkProcurementInvoice(admin: PocketBase, actor: WarehouseActor, invoiceId: string, links: InvoiceLinks) {
  if (!idValid(invoiceId)) throw new WorkflowIssueError('Factură invalidă.');
  await invoiceAccess(admin,actor,links,true);
  for(let attempt=0;attempt<4;attempt++) {
    const record = await admin.collection('procurement_invoices').getOne(invoiceId,{requestKey:null}).catch(error=>{if(Number(error.status)===404)throw new WorkflowIssueError('Factura nu mai există. Reîncarcă lista.',404);throw error;});
    if (!record.image) throw new WorkflowIssueError('Factura nu are o imagine disponibilă.',409);
    record.links ||= [];
    if (!Array.isArray(record.links)) throw new WorkflowIssueError('Legăturile facturii sunt invalide.',409);
    for (const orderId of new Set((record.links as InvoiceLinks).map(link=>link.orderId))) {
      try { await actor.client!.collection('comenzi').getOne(orderId,{fields:'id',requestKey:null}); }
      catch { throw new WorkflowIssueError('Nu ai acces la toate comenzile acestei facturi.',403); }
    }
    const before = canonicalLinks(record.links), next = canonicalLinks([...before,...links]);
    if (next.length>100) throw new WorkflowIssueError('O factură poate fi asociată cu maximum 100 de materiale.');
    if (next.length===before.length) return {id:invoiceId,added:0,total:next.length};
    const fingerprint = JSON.stringify(before), guardId = createHash('sha256').update('invoice-links:'+invoiceId+':'+fingerprint).digest('hex').slice(0,15);
    const batch = admin.createBatch();
    batch.collection('workflow_issue_commits').create({id:guardId,kind:'cursor',issue_key:invoiceId,fingerprint:'procurement-invoice-link:'+invoiceId,cursor:{actor:actor.id}});
    batch.collection('procurement_invoices').update(invoiceId,{links:next});
    try { await batch.send();return {id:invoiceId,added:next.length-before.length,total:next.length}; }
    catch(error) {
      if (Number((error as {status?:number}).status)!==400 || attempt===3) throw error;
      // Another link request may have won the same snapshot. Reread and merge;
      // the batch rolls back the guard if updating the invoice fails.
    }
  }
  throw new WorkflowIssueError('Factura a fost modificată simultan. Reîncearcă.',409);
}
export async function readProcurementInvoice(admin: PocketBase, actor: WarehouseActor, id: string) {
  if (!idValid(id)) throw new WorkflowIssueError('Factură invalidă.');
  const record = await admin.collection('procurement_invoices').getOne(id);
  const access = await mobileProcurementAccess(admin, actor);
  if (!access.provisionView) throw new WorkflowIssueError('Nu ai acces la factură.', 403);
  let visible = false, allVisible = true;
  record.links ||= []; if (!record.links.length) visible = true;
  for (const orderId of new Set((record.links as InvoiceLinks).map(link => link.orderId))) { try { await actor.client!.collection('comenzi').getOne(orderId, { fields: 'id', requestKey: null }); visible = true; } catch { allVisible = false; } }
  if (!visible) throw new WorkflowIssueError('Nu ai acces la comenzile facturii.',403);
  const token = await admin.files.getToken();
  const response = await fetch(admin.files.getURL(record, record.image, { token }), { cache: 'no-store', signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new WorkflowIssueError('Imaginea facturii nu a putut fi încărcată.',503);
  return new Response(await response.arrayBuffer(), { headers: { 'Content-Type': response.headers.get('content-type') || 'image/jpeg', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'X-Invoice-Can-Delete': access.provisionEdit && allVisible ? '1' : '0', 'X-Invoice-Linked-Materials': String(record.links.length) } });
}

/** An invoice may cover several orders: deletion requires write access and
 * visibility of every linked order, including when a material row was removed. */
export async function deleteProcurementInvoice(admin: PocketBase, actor: WarehouseActor, id: string) {
  if (!idValid(id)) throw new WorkflowIssueError('Factură invalidă.');
  const access = await mobileProcurementAccess(admin, actor);
  if (!access.provisionEdit) throw new WorkflowIssueError('Nu ai drept de ștergere a facturilor.', 403);
  const record = await admin.collection('procurement_invoices').getOne(id).catch(error => { if (Number(error.status) === 404) return null; throw error; });
  if (!record) return { ok: true, alreadyDeleted: true };
  const links = (record.links || []) as InvoiceLinks;
  if (!Array.isArray(links)) throw new WorkflowIssueError('Legăturile facturii sunt invalide. Cere verificarea unui administrator.', 409);
  for (const orderId of new Set(links.map(link => link.orderId))) {
    try { await actor.client!.collection('comenzi').getOne(orderId, {fields:'id',requestKey:null}); }
    catch { throw new WorkflowIssueError('Factura este asociată și unor comenzi la care nu ai acces. Nu a fost ștearsă.',403); }
  }
  await admin.collection('procurement_invoices').delete(id, {requestKey:null}).catch(error => { if (Number(error.status) !== 404) throw error; });
  return { ok: true };
}
