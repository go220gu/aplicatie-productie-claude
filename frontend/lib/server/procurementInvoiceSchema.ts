import type PocketBase from 'pocketbase';
import { WorkflowIssueError } from './workflowIssuesService';
export async function ensureProcurementInvoiceSchema(admin: PocketBase) {
  let collection;
  try { collection = await admin.collections.getOne('procurement_invoices'); }
  catch { throw new WorkflowIssueError('Facturile necesită colecția procurement_invoices. Importă repair-collection.json cu Merge with the existing collections.', 503); }
  const expected = { actor: 'text', links: 'json', image: 'file' };
  const missing = Object.entries(expected).filter(([name, type]) => !collection.fields?.some(field => field.name === name && field.type === type)).map(([name]) => name);
  if (missing.length) throw new WorkflowIssueError(`Colecția procurement_invoices este incompletă. Lipsesc câmpurile: ${missing.join(', ')}. Importă pocketbase/procurement-invoices/repair-collection.json cu Merge with the existing collections, fără ștergeri.`, 503);
  if (!collection.fields.find(field => field.name === 'image')?.protected) throw new WorkflowIssueError('Câmpul image din procurement_invoices trebuie să fie Protected. Activează protecția înainte de încărcarea facturilor.', 503);
}
