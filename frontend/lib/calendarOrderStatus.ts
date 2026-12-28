import {isSurveyJob} from './surveyJobs';
import pb from '@/lib/pocketbase';
const key = (value: unknown) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/[\s-]+/g, '_');
/** Runs after a successful calendar write: declining changes only the status decision. */
export async function calendarOrderInProduction(orderId?: string | null): Promise<void> {
  if (!orderId || isSurveyJob(orderId) || orderId.startsWith('machine-task:')) return;
  const statuses = await pb.collection('workflow_statuses').getFullList({ fields: 'slug,nume', requestKey: null });
  const production = statuses.find(row => key(row.nume) === 'in_productie') || statuses.find(row => key(row.slug) === 'in_productie');
  if (!production?.slug) throw new Error('Calendarul a fost salvat, dar statusul „În producție” nu există în configurare.');
  for (let attempt = 0; attempt < 3; attempt++) {
    const order = await pb.collection('comenzi').getOne(orderId, { requestKey: null });
    if (order.status === production.slug) return;
    const definition = statuses.find(row => row.slug === order.status), normalized = key(definition?.nume || order.status);
    if (['livrat', 'livrata', 'on_hold', 'onhold'].includes(normalized) || ['livrat','livrata','on_hold','onhold'].includes(key(order.status))) {
      const label = definition?.nume || order.status, name = [(order.ibee_id || order.numar) && `#${order.ibee_id || order.numar}`, order.titlu].filter(Boolean).join(' · ') || order.id;
      if (!window.confirm(`Comanda ${name} are statusul „${label}”. Ești sigur că vrei să îl schimbi în „${production.nume || 'În producție'}”?`)) return;
    }
    const latest = await pb.collection('comenzi').getOne(orderId, { requestKey: null });
    if (latest.status !== order.status) continue;
    await pb.collection('comenzi').update(orderId, { status: production.slug }); return;
  }
  throw new Error('Calendarul a fost salvat, dar statusul comenzii a fost schimbat între timp. Verifică statusul actual.');
}
export async function reportCalendarProductionStatus(orderId?: string | null) {
  try { await calendarOrderInProduction(orderId); }
  catch (error) { window.alert(error instanceof Error ? error.message : 'Calendarul a fost salvat, dar statusul nu a putut fi actualizat.'); }
}
