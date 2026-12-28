import { workflowServerAccess } from './workflowIssuesHttp';
import { WorkflowIssueError } from './workflowIssuesService';
import { enforceAppFeature } from './appFeaturesService';
import { changeWarehouseQr, readWarehouseQr } from './mobileWarehouseService';
import { listOrderedMaterials } from './mobileProcurementService';
import { listProcurementInvoices, saveProcurementInvoice, readProcurementInvoice, deleteProcurementInvoice, availableProcurementInvoices, linkProcurementInvoice, updateProcurementInvoice } from './procurementInvoicesService';
import type { InvoiceLinks } from '../mobileProcurement';
export function mobileProcurementHandlers(mode: 'warehouse' | 'ordered' | 'invoices', dependencies = workflowServerAccess) {
  const handle = async (request: Request) => {
    const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
    try {
      const url = new URL(request.url), origin = request.headers.get('origin');
      if (origin && origin !== url.origin) throw new WorkflowIssueError('Origine nepermisă.',403);
      const actor = await dependencies.authenticate(request), admin = await dependencies.administrator();
      if (mode !== 'warehouse') await enforceAppFeature(admin, 'procurementReceipts');
      if (mode === 'warehouse') return json(request.method === 'POST' ? await changeWarehouseQr(admin, actor, await dependencies.readBody(request)) : await readWarehouseQr(admin, actor, url.searchParams.get('id') || ''));
      if (mode === 'ordered') return json(await listOrderedMaterials(admin, actor, Math.min(100000, Math.max(1, Math.floor(Number(url.searchParams.get('page')) || 1))), {
        flows: url.searchParams.has('flows') ? (url.searchParams.get('flows') || '').split(',').filter(Boolean) : undefined,
        ignoreDelivered: url.searchParams.get('ignoreDelivered') === '1',
      }));
      if (request.method === 'GET') return url.searchParams.get('available') === '1' ? json(await availableProcurementInvoices(admin,actor,Number(url.searchParams.get('page') || 1),url.searchParams.get('search') || '',url.searchParams.get('stare') || '')) : url.searchParams.has('id') ? await readProcurementInvoice(admin, actor, url.searchParams.get('id')!) : json(await listProcurementInvoices(admin, actor, url.searchParams.get('orderId') || ''));
      if (request.method === 'DELETE') return json(await deleteProcurementInvoice(admin, actor, url.searchParams.get('id') || ''));
      if (request.method !== 'POST') throw new WorkflowIssueError('Metodă neacceptată.',405);
      if (request.headers.get('content-type')?.includes('application/json')) {
        const body = await dependencies.readBody(request);
        if (body.action === 'date') return json(await updateProcurementInvoice(admin, actor, String(body.id || ''), body));
        if (body.action !== 'link') throw new WorkflowIssueError('Acțiune necunoscută.');
        return json(await linkProcurementInvoice(admin,actor,String(body.id || ''),body.links as InvoiceLinks));
      }
      const reader = request.body?.getReader(); if (!reader) throw new WorkflowIssueError('Factură lipsă.');
      const parts: Uint8Array[] = []; let size = 0;
      for (;;) { const part = await reader.read(); if (part.done) break; size += part.value.length; if (size > 2700000) { await reader.cancel(); throw new WorkflowIssueError('Imaginea este prea mare.',413); } parts.push(part.value); }
      const form = await new Response(Buffer.concat(parts), { headers: { 'Content-Type': request.headers.get('content-type') || '' } }).formData(), file = form.get('image');
      if (!(file instanceof Blob)) throw new WorkflowIssueError('Imagine lipsă.');
      let links: InvoiceLinks; try { links = JSON.parse(String(form.get('links') || '[]')); if (!Array.isArray(links)) throw Error(); } catch { throw new WorkflowIssueError('Selecție de materiale invalidă.'); }
      return json(await saveProcurementInvoice(admin, actor, links, file, String(form.get('operationId') || ''), Object.fromEntries(['furnizor','numar','data','valoare','moneda','nota'].flatMap(key => form.has(key) ? [[key, String(form.get(key))]] : []))));
    } catch (error) {
      if (error instanceof WorkflowIssueError) return json({ error: error.message }, error.status);
      console.error('Mobile procurement request failed', { mode, status: Number((error as {status?:number}).status) || 500 });
      return json({ error: mode === 'invoices' ? 'Facturile nu au putut fi încărcate/salvate. Verifică instalarea colecției procurement_invoices.' : 'Operațiunea nu a reușit. Reîncarcă și verifică legătura cu PocketBase și Batch Web API.' },503);
    }
  };
  return { GET: handle, POST: handle, DELETE: handle };
}
