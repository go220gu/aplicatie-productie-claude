import { routeNotificationEvent, isCenterActive } from './notificationClient';
import pb from './pocketbase';

export type RecipientsType = 'agent' | 'operators' | 'admins' | 'agent_si_operators' | 'persoane_comanda' | 'persoane_comanda_cu_aprovizionare' | 'toti_userii';

// Nou: config flexibil pentru recipients
export interface RecipientsConfig {
    agent?: boolean;
    operators?: boolean;
    aprovizionare?: boolean;
    admins?: boolean;
    toti_userii?: boolean;
    toti_din_comanda?: boolean;  // Agent + operatori (echipa comenzii)
    custom_users?: string[];  // Array de userId-uri specifice
}

export type NotificationRule = {
    id: string; slug: string; category: string; label: string; template: string;
    placeholders?: string; active: boolean; recipients?: RecipientsType; recipients_config?: RecipientsConfig;
};
export type StatusRule = {
    id: string; label: string; status_slugs: string[]; user_ids: string[]; template: string; active: boolean;
};
type RecipientOrder = {
    titlu?: string; planificare_resurse?: unknown; tags_persoane?: string[];
    agent_vanzari_ref?: string | { id: string; user_account?: string | { id: string } };
};
type OperatorTag = { user_associated?: string };
import type { StockAlert } from './warehouseRecords';

export interface NotificationPayload {
    titlu?: string;
    client?: string;
    status?: string;
    prioritate?: string;
    utilaj?: string;
    operator?: string;
    operatiune?: string;
    data?: string;
    mesaj?: string;
    nume_utilizator?: string;
    [key: string]: string | undefined;
}

export interface NotificationContext {
    comandaId?: string;
    link?: string;
    /** ID-uri suplimentare de useri (ex: mentionați în chat) */
    extraUserIds?: string[];
}

export { NOTIFICATION_SLUGS } from './notificationEvents';
import { NOTIFICATION_SLUGS } from './notificationEvents';

// --- REZOLVARE DESTINATARI din comandă ---
export async function usersWithRole(role: 'admin' | 'aprovizionare', client = pb) {
    // PocketBase JSON arrays and multi-select fields support different equality filters.
    const candidates = await client.collection('users').getFullList<{ id: string; roluri: string[] | string }>({
        filter: client.filter('roluri ?~ {:role}', { role }), fields: 'id,roluri', requestKey: null,
    }).catch(() => []);
    return candidates.filter(({ roluri }) => Array.isArray(roluri) ? roluri.includes(role) : roluri === role);
}

async function addTagAccounts(ids: Set<string>, refs: string[], allowNames: boolean, client = pb) {
    if (!refs.length) return;
    const tags = await client.collection('global_tags').getFullList<OperatorTag & { id: string; nume: string }>({
        fields: 'id,nume,user_associated', requestKey: null,
    }).catch(() => []);
    for (const ref of refs) {
        const tag = tags.find(t => t.id === ref) ?? (allowNames ? tags.find(t => t.nume === ref) : undefined);
        if (tag?.user_associated) ids.add(tag.user_associated);
    }
}

export async function getRecipientIdsForOrder(comandaId: string, recipientsType: string, client = pb): Promise<string[]> {
    const ids = new Set<string>();
    try {
        const order = await client.collection('comenzi').getOne<RecipientOrder>(comandaId, { requestKey: null });
        const team = ['agent_si_operators', 'persoane_comanda', 'persoane_comanda_cu_aprovizionare'].includes(recipientsType);
        if (team || recipientsType === 'agent') {
            const ref = order.agent_vanzari_ref;
            const agent = typeof ref === 'string' && ref
                ? await client.collection('agenti_vanzari').getOne<{ user_account?: string }>(ref, { fields: 'user_account', requestKey: null }).catch(() => null)
                : typeof ref === 'object' ? ref : null;
            const account = agent?.user_account;
            const uid = typeof account === 'string' ? account : account?.id;
            if (uid) ids.add(uid);
        }
        if (team || recipientsType === 'operators') {
            await addTagAccounts(ids, order.tags_persoane || [], true, client);
        }
        if (recipientsType === 'admins' || recipientsType === 'persoane_comanda_cu_aprovizionare') {
            const role = recipientsType === 'admins' ? 'admin' : 'aprovizionare';
            for (const user of await usersWithRole(role, client)) ids.add(user.id);
        }
        if (recipientsType === 'toti_userii') {
            const users = await client.collection('users').getFullList<{ id: string }>({ fields: 'id', requestKey: null });
            users.forEach(user => ids.add(user.id));
        }
    } catch (error) {
        console.error('[getRecipientIdsForOrder]', error);
    }
    return Array.from(ids);
}

function getIconType(category: string): string {
    switch (category) {
        case 'gantt': return 'alert';
        case 'operator': return 'success';
        default: return 'info';
    }
}

/** Icon reprezentativ (emoji) pentru slug - afișat în listă notificări */
export function getIconForSlug(slug: string): string {
    const icons: Record<string, string> = {
        comanda_noua: '📋',
        comanda_status: '🔄',
        comanda_prioritate: '⚠️',
        comanda_in_productie: '▶️',
        comanda_iesit_productie: '⏹️',
        flux_led: '🚦',
        chat_mesaj: '💬',
        chat_fisiere: '📎',
        chat_mesaj_rapid: '✉️',
        gantt_suplimentare: '📅',
        gantt_perioada_modificata: '📆',
        gantt_comanda_mutata: '🔀',
        gantt_job_zi_curenta: '🆕',
        operator_activitate: '🔧',
        estimari_modificate: '📐',
        aprovizionare_modificata: '📦',
        comanda_tag_modificat: '🏷️',
        logistica_modificata: '🚚',
        detalii_modificate: '📝',
        comanda_mention: '👤',
        deadline_mutat: '⏰',
    };
    return icons[slug] || '🔔';
}

// --- TRIMITE NOTIFICARE DIN REGULA (slug + context) ---
export async function sendFromRule(
    slug: keyof typeof NOTIFICATION_SLUGS | string,
    payload: NotificationPayload,
    context: NotificationContext
): Promise<void> {
    if (await routeNotificationEvent(String(slug), payload, context)) return;
    
    // MUTĂM LOGICA PE SERVER pentru acces admin la global_tags
    if (typeof window !== 'undefined') {
        const origin = window.location.origin;
        try {
            const res = await fetch(`${origin}/api/notify`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + pb.authStore.token },
                body: JSON.stringify({ slug, payload, context })
            });
            const data = await res.json();
            if (data.ok) {
                console.log('[sendFromRule] ✅ Server-side notification success:', data.recipientCount, 'recipients');
            } else {
                console.error('[sendFromRule] ❌ Server-side notification failed:', data.error);
            }
        } catch (error) {
            console.error('[sendFromRule] ❌ API call failed:', error);
        }
        return;
    }
    
    // Fallback pentru server-side calls (nu ar trebui să ajungem aici)
    console.log('[sendFromRule] Running in SSR context');
    try {
        const rule = await pb.collection('notification_rules').getFirstListItem<Omit<NotificationRule, 'recipients_config'> & { recipients_config?: RecipientsConfig | string }>(`slug="${slug}"`, { requestKey: null }).catch(() => null);
        if (!rule) {
            console.warn('[sendFromRule] ❌ Regula nu există în PocketBase:', slug);
            return;
        }
        if (!rule.active) {
            console.warn('[sendFromRule] ⚠️ Regula există dar e dezactivată:', slug);
            return;
        }
        console.log('[sendFromRule] ✅ Regulă găsită și activă:', slug, 'recipients_config:', rule.recipients_config, 'recipients (vechi):', rule.recipients);

        const template = rule.template || '';
        let message = template;
        Object.keys(payload).forEach(key => {
            message = message.replace(new RegExp(`\\{${key}\\}`, 'g'), payload[key] ?? '?');
        });

        let userIds: string[] = [...(context.extraUserIds || [])];
        
        // Verifică dacă există recipients_config (noul format flexibil)
        let recipientsConfig = rule.recipients_config;
        
        console.log('[sendFromRule] recipients_config RAW:', recipientsConfig, 'type:', typeof recipientsConfig);
        
        // PocketBase poate returna JSON ca string, trebuie parsat
        if (typeof recipientsConfig === 'string') {
            try {
                recipientsConfig = JSON.parse(recipientsConfig);
                console.log('[sendFromRule] recipients_config după parse:', recipientsConfig);
            } catch (e) {
                console.error('[sendFromRule] Eroare parse JSON recipients_config:', e);
                recipientsConfig = undefined;
            }
        }
        
        if (recipientsConfig && typeof recipientsConfig === 'object' && Object.keys(recipientsConfig).length > 0) {
            console.log('[sendFromRule] Folosesc recipients_config (nou):', recipientsConfig);
            // Nou format: checkboxuri multiple
            if (context.comandaId) {
                const ids = new Set<string>();
                
                // Agent
                if (recipientsConfig.agent) {
                    const agentIds = await getRecipientIdsForOrder(context.comandaId, 'agent');
                    agentIds.forEach(id => ids.add(id));
                }
                
                // Operatori (tags_persoane)
                if (recipientsConfig.operators) {
                    const opIds = await getRecipientIdsForOrder(context.comandaId, 'operators');
                    opIds.forEach(id => ids.add(id));
                }
                
                // Aprovizionare
                if (recipientsConfig.aprovizionare) {
                    for (const user of await usersWithRole('aprovizionare')) ids.add(user.id);
                }
                
                // Admins
                if (recipientsConfig.admins) {
                    const adminIds = await getRecipientIdsForOrder(context.comandaId, 'admins');
                    adminIds.forEach(id => ids.add(id));
                }
                
                // Toți userii (din aplicație)
                if (recipientsConfig.toti_userii) {
                    const allIds = await getRecipientIdsForOrder(context.comandaId, 'toti_userii');
                    allIds.forEach(id => ids.add(id));
                }
                
                // Toți din comandă (agent + operatori)
                if (recipientsConfig.toti_din_comanda) {
                    const comIds = await getRecipientIdsForOrder(context.comandaId, 'persoane_comanda');
                    comIds.forEach(id => ids.add(id));
                }
                
                ids.forEach(id => userIds.push(id));
            }
            
            // Custom users (useri specifici selectați manual)
            if (recipientsConfig.custom_users && Array.isArray(recipientsConfig.custom_users)) {
                recipientsConfig.custom_users.forEach(id => userIds.push(id));
            }
        } else {
            console.log('[sendFromRule] Recipients config gol sau invalid, folosesc recipients vechi');
            // Vechi format: recipients ca string simplu (pentru compatibilitate)
            const recipientsType = rule.recipients || 'agent';
            console.log('[sendFromRule] Folosesc recipients (vechi format):', recipientsType);
            const orderBasedTypes = ['agent', 'operators', 'agent_si_operators', 'admins', 'persoane_comanda', 'persoane_comanda_cu_aprovizionare', 'toti_userii'];
            if (context.comandaId && orderBasedTypes.includes(recipientsType)) {
                const fromOrder = await getRecipientIdsForOrder(context.comandaId, recipientsType);
                fromOrder.forEach(id => userIds.push(id));
            }
        }
        
        userIds = [...new Set(userIds)];

        console.log('[sendFromRule] Total destinatari găsiți:', userIds.length, 'IDs:', userIds);
        
        if (userIds.length === 0) {
            console.warn('[sendFromRule] ❌ NICIUN DESTINATAR! Recipients config:', recipientsConfig, 'comandaId:', context.comandaId);
            return;
        }

        const link = context.link || (context.comandaId ? `/comenzi/${context.comandaId}` : '#');
        const tip = getIconType(rule.category || 'comenzi');
        const iconEmoji = getIconForSlug(slug);
        const displayText = (iconEmoji ? iconEmoji + ' ' : '') + message;

        await Promise.all(userIds.map(uid =>
            pb.collection('notificari').create({
                user_id: uid,
                text: displayText,
                link,
                citit: false,
                tip
            }, { requestKey: null })
        ));
        console.log('[sendFromRule] ✅ Notificări create pentru', userIds.length, 'useri');
        
        triggerPushToUsers(userIds, displayText, link);
        console.log('[sendFromRule] ✅ Push notifications trimise');
    } catch (error) {
        console.error(`[sendFromRule] ❌ EROARE (${slug}):`, error);
    }
}

// --- SMART (cu lista de useri pasată explicit) ---
export async function sendSmartNotification(
    eventSlug: string,
    payload: NotificationPayload,
    targetUserIds: string[],
    link: string = '#'
): Promise<void> {
    if (await routeNotificationEvent(eventSlug, payload, { link, extraUserIds: targetUserIds })) return;
    try {
        const rule = await pb.collection('notification_rules').getFirstListItem<Omit<NotificationRule, 'recipients_config'> & { recipients_config?: RecipientsConfig | string }>(`slug="${eventSlug}"`, { requestKey: null }).catch(() => null);
        if (!rule || !rule.active) return;

        let message = rule.template || '';
        Object.keys(payload).forEach(key => {
            message = message.replace(new RegExp(`\\{${key}\\}`, 'g'), payload[key] ?? '?');
        });
        const iconEmoji = getIconForSlug(eventSlug);
        const displayText = (iconEmoji ? iconEmoji + ' ' : '') + message;

        const tip = getIconType(rule.category || 'comenzi');
        await Promise.all(targetUserIds.map(uid =>
            pb.collection('notificari').create({
                user_id: uid,
                text: displayText,
                link,
                citit: false,
                tip
            }, { requestKey: null })
        ));
        triggerPushToUsers(targetUserIds, displayText, link);
    } catch (error) {
        console.error(`sendSmartNotification (${eventSlug}):`, error);
    }
}

/** Trimite notificări Web Push către dispozitive (fire-and-forget, doar în browser) */
function triggerPushToUsers(userIds: string[], text: string, link: string): void {
    if (typeof window === 'undefined' || userIds.length === 0) return;
    const origin = window.location.origin;
    fetch(`${origin}/api/push-send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + pb.authStore.token },
        body: JSON.stringify({
            notifications: userIds.map((userId) => ({ userId, text, link: link || '/' })),
        }),
    }).catch((err) => console.warn('Push send failed', err));
}

/** Returnează ID-urile userilor asociați cu tag-urile date (din global_tags.linked_operators) */
export async function getLinkedUserIdsForTags(tagNames: string[]): Promise<string[]> {
    const ids = new Set<string>();
    if (tagNames.length === 0) return [];
    try {
        const filter = tagNames.map(t => pb.filter('nume={:name}', { name: t })).join(' || ');
        const tagsRes = await pb.collection('global_tags').getFullList<{ linked_operators?: string[]; expand?: { linked_operators?: OperatorTag | OperatorTag[] } }>({ expand: 'linked_operators', filter, requestKey: null }).catch(() => []);
        const unexpanded: string[] = [];
        for (const tag of tagsRes) {
            if (tag.expand?.linked_operators) {
                const ops = Array.isArray(tag.expand.linked_operators) ? tag.expand.linked_operators : [tag.expand.linked_operators];
                ops.forEach((op) => { if (op?.user_associated) ids.add(op.user_associated); });
            } else if (Array.isArray(tag.linked_operators)) {
                unexpanded.push(...tag.linked_operators);
            }
        }
        await addTagAccounts(ids, unexpanded, false);
    } catch (e) { console.error('getLinkedUserIdsForTags:', e); }
    return Array.from(ids);
}

// --- NOTIFICĂRI LA SCHIMBAREA STATUSULUI (reguli custom: status → useri) ---
export async function sendStatusNotificationRules(
    comandaId: string,
    newStatusSlug: string,
    payload: { titlu?: string; client?: string; status?: string }
): Promise<void> {
    if (await isCenterActive()) return;
    try {
        const rules = await pb.collection('status_notification_rules').getFullList<StatusRule>({
            filter: 'active = true',
            requestKey: null
        }).catch((e) => { console.error('[status_notification_rules]', e); return []; });
        const link = `/comenzi/${comandaId}`;
        const statusNume = payload.status || newStatusSlug;
        const titlu = payload.titlu ?? '';
        const client = payload.client ?? '';
        for (const rule of rules) {
            const slugs: string[] = Array.isArray(rule.status_slugs) ? rule.status_slugs : [];
            if (!slugs.includes(newStatusSlug)) continue;
            const userIds: string[] = Array.isArray(rule.user_ids) ? rule.user_ids : [];
            if (userIds.length === 0) continue;
            const message = (rule.template || 'Comandă {titlu} – status: {status}')
                .replace(/\{titlu\}/g, titlu)
                .replace(/\{client\}/g, client)
                .replace(/\{status\}/g, statusNume);
            const displayText = '🔔 ' + message;
            for (const uid of userIds) {
                try {
                    await pb.collection('notificari').create({
                        user_id: uid,
                        text: displayText,
                        link,
                        citit: false,
                        tip: 'info'
                    }, { requestKey: null });
                } catch (err) {
                    console.error('[sendStatusNotificationRules] Eroare creare notificare pentru user', uid, err);
                }
            }
            triggerPushToUsers(userIds, displayText, link);
        }
    } catch (e) {
        console.error('sendStatusNotificationRules:', e);
    }
}

// --- ALARME STOC MATERIAL: când stocul scade sub prag, notifică userii setați ---
export async function checkMaterialStockAlerts(
    materialId: string,
    totalStockInUnit: number,
    materialName?: string,
    unitateMasura?: string
): Promise<void> {
    const isDev = typeof process !== 'undefined' && process.env.NODE_ENV === 'development';
    try {
        // requestKey: null = refetch mereu (evită cache/anonulare); fără filter în API, filtrăm în cod
        const allAlerts = await pb.collection('material_stock_alerts').getFullList<StockAlert>({
            requestKey: null
        }).catch((e) => { console.error('[material_stock_alerts] getFullList', e); return []; });
        const activeAlerts = allAlerts.filter((a) => a.active === true || a.active === 'true');
        if (isDev) console.log('[checkMaterialStockAlerts] allAlerts count', allAlerts.length, 'active', activeAlerts.length, 'materialId', materialId, 'totalStock', totalStockInUnit);
        const alerts = activeAlerts.filter((a) => (typeof a.material_id === 'string' ? a.material_id : a.material_id?.id) === materialId);
        if (isDev) console.log('[checkMaterialStockAlerts] alerts for this material', alerts.length, alerts.map((a) => ({ prag_min: a.prag_min, notify_user_ids: a.notify_user_ids })));
        const totalNum = Number(totalStockInUnit);
        for (const alert of alerts) {
            const prag = Number(alert.prag_min);
            if (isNaN(prag) || isNaN(totalNum) || totalNum >= prag) continue;
            const userIds: string[] = Array.isArray(alert.notify_user_ids) ? alert.notify_user_ids : [];
            if (userIds.length === 0) continue;
            const nume = materialName ?? 'Material';
            const um = unitateMasura ?? '';
            const text = `⚠️ Stoc scăzut: ${nume} – stoc actual ${totalNum} ${um} (prag minim: ${prag} ${um})`;
            if (isDev) console.log('[checkMaterialStockAlerts] trimit notificări', userIds.length, 'useri');
            for (const uid of userIds) {
                try {
                    await pb.collection('notificari').create({
                        user_id: uid,
                        text,
                        link: '/magazie',
                        citit: false,
                        tip: 'alert'
                    }, { requestKey: null });
                } catch (err) {
                    console.error('[checkMaterialStockAlerts] Eroare creare notificare pentru user', uid, err);
                }
            }
            triggerPushToUsers(userIds, text, '/magazie');
        }
    } catch (e) {
        console.error('checkMaterialStockAlerts:', e);
    }
}

// --- LEGACY: păstrăm pentru compatibilitate; redirecționează către regula potrivită ---
export async function sendNotification(
    targetId: string,
    title: string,
    message: string,
    link: string = '#'
): Promise<void> {
    try {
        const order = await pb.collection('comenzi').getOne<RecipientOrder>(targetId, { expand: 'agent_vanzari_ref', requestKey: null }).catch(() => null);
        if (!order) return;

        const agentRef = order.agent_vanzari_ref;
        const userIds: string[] = [];
        if (agentRef) {
            const agentId = typeof agentRef === 'string' ? agentRef : agentRef.id;
            const agentRow = await pb.collection('agenti_vanzari').getOne(agentId, { fields: 'user_account', requestKey: null }).catch(() => null);
            if (agentRow?.user_account) userIds.push(agentRow.user_account);
        }

        const displayText = `${title}: ${message}`;
        const notifLink = link || `/comenzi/${targetId}`;
        for (const uid of userIds) {
            await pb.collection('notificari').create({
                user_id: uid,
                text: displayText,
                link: notifLink,
                citit: false,
                tip: 'info'
            }, { requestKey: null });
        }
        triggerPushToUsers(userIds, displayText, notifLink);
    } catch (error) {
        console.error('Eroare sendNotification:', error);
    }
}
