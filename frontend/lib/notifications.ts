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
export async function getRecipientIdsForOrder(
    comandaId: string,
    recipientsType: string
): Promise<string[]> {
    const ids = new Set<string>();
    console.log('[getRecipientIdsForOrder] START - comandaId:', comandaId, 'recipientsType:', recipientsType);
    try {
        const order = await pb.collection('comenzi').getOne(comandaId, {
            expand: 'agent_vanzari_ref,agent_vanzari_ref.user_account',
            requestKey: null
        });
        const plan = order.planificare_resurse || {};
        const tagsPersoane = order.tags_persoane || [];
        console.log('[getRecipientIdsForOrder] Comandă:', { titlu: order.titlu, plan, tagsPersoane });

        if (recipientsType === 'agent' || recipientsType === 'agent_si_operators') {
            const agentRef = order.agent_vanzari_ref;
            let uid: string | null = null;
            if (agentRef && typeof agentRef === 'object' && 'user_account' in agentRef) {
                const ua = (agentRef as any).user_account;
                uid = typeof ua === 'object' && ua?.id ? ua.id : (ua || null);
            } else if (typeof agentRef === 'string') {
                const agentRow = await pb.collection('agenti_vanzari').getOne(agentRef, { fields: 'user_account', requestKey: null }).catch(() => null);
                uid = agentRow?.user_account || null;
            }
            if (uid) ids.add(uid);
        }

        if (recipientsType === 'operators' || recipientsType === 'agent_si_operators') {
            // Operatorii utilajelor sunt deja în tags_persoane (adăugați automat de machine-operators)
            // Folosim user_associated din global_tags pentru a găsi user-ul asociat fiecărui tag
            const allTags = await pb.collection('global_tags').getFullList({ fields: 'nume,user_associated', requestKey: null }).catch(() => ({ items: [] }));
            const tagsList = (allTags as any).items || [];
            
            for (const tagName of tagsPersoane) {
                const tagObj = tagsList.find((t: any) => t.nume === tagName);
                if (tagObj && tagObj.user_associated) {
                    ids.add(tagObj.user_associated);
                }
            }
        }

        if (recipientsType === 'admins') {
            const admins = await pb.collection('users').getFullList({ filter: 'roluri ?~ "admin"', requestKey: null }).catch(() => ({ items: [] }));
            (admins as any).items?.forEach((u: any) => { if (u.id) ids.add(u.id); });
        }

        // Persoane pe comandă: agent + toți userii din tags_persoane (care conțin deja operatorii utilajelor)
        if (recipientsType === 'persoane_comanda' || recipientsType === 'persoane_comanda_cu_aprovizionare') {
            console.log('[getRecipientIdsForOrder] Procesare persoane_comanda...');
            
            // 1. Adaugă agentul
            const agentRef = order.agent_vanzari_ref;
            console.log('[getRecipientIdsForOrder] Agent ref:', agentRef);
            let uid: string | null = null;
            if (agentRef && typeof agentRef === 'object' && 'user_account' in agentRef) {
                const ua = (agentRef as any).user_account;
                uid = typeof ua === 'object' && ua?.id ? ua.id : (ua || null);
            } else if (typeof agentRef === 'string') {
                const agentRow = await pb.collection('agenti_vanzari').getOne(agentRef, { fields: 'user_account', requestKey: null }).catch(() => null);
                uid = agentRow?.user_account || null;
            }
            if (uid) {
                console.log('[getRecipientIdsForOrder] ✅ Agent găsit:', uid);
                ids.add(uid);
            } else {
                console.log('[getRecipientIdsForOrder] ⚠️ Agent nu are user_account');
            }

            // 2. Adaugă toți userii din tags_persoane (folosind user_associated din global_tags)
            const tagsPersoane = order.tags_persoane || [];
            console.log('[getRecipientIdsForOrder] Tags persoane:', tagsPersoane);
            
            const allTags = await pb.collection('global_tags').getFullList({ fields: 'nume,user_associated', requestKey: null }).catch(() => ({ items: [] }));
            const tagsList = (allTags as any).items || [];
            console.log('[getRecipientIdsForOrder] Total tags din global_tags:', tagsList.length);
            
            for (const tagName of tagsPersoane) {
                const tagObj = tagsList.find((t: any) => t.nume === tagName);
                if (tagObj) {
                    console.log('[getRecipientIdsForOrder] Tag găsit:', tagName, 'user_associated:', tagObj.user_associated);
                    if (tagObj.user_associated) {
                        ids.add(tagObj.user_associated);
                    } else {
                        console.warn('[getRecipientIdsForOrder] ⚠️ Tag FĂRĂ user_associated:', tagName);
                    }
                } else {
                    console.warn('[getRecipientIdsForOrder] ❌ Tag NU EXISTĂ în global_tags:', tagName);
                }
            }

            // 3. Pentru persoane_comanda_cu_aprovizionare: adăugăm și userii cu rolul aprovizionare
            if (recipientsType === 'persoane_comanda_cu_aprovizionare') {
                console.log('[getRecipientIdsForOrder] Adăugare useri cu rol aprovizionare...');
                const aprovUsers = await pb.collection('users').getFullList({ filter: 'roluri ?~ "aprovizionare"', fields: 'id', requestKey: null }).catch(() => ({ items: [] }));
                const aprovCount = (aprovUsers as any).items?.length || 0;
                console.log('[getRecipientIdsForOrder] Useri aprovizionare găsiți:', aprovCount);
                (aprovUsers as any).items?.forEach((u: any) => { if (u.id) ids.add(u.id); });
            }
            
            console.log('[getRecipientIdsForOrder] Total IDs adăugate pentru persoane_comanda:', ids.size);
        }

        if (recipientsType === 'toti_userii') {
            const allUsers = await pb.collection('users').getFullList({ fields: 'id', requestKey: null }).catch(() => ({ items: [] }));
            (allUsers as any).items?.forEach((u: any) => { if (u.id) ids.add(u.id); });
        }
    } catch (e) {
        console.error('[getRecipientIdsForOrder] ❌ EROARE:', e);
    }
    const result = Array.from(ids);
    console.log('[getRecipientIdsForOrder] ✅ Returnat', result.length, 'destinatari:', result);
    return result;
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
    console.log('[sendFromRule] Called with slug:', slug, 'payload:', payload, 'context:', context);
    
    // MUTĂM LOGICA PE SERVER pentru acces admin la global_tags
    if (typeof window !== 'undefined') {
        const origin = window.location.origin;
        try {
            const res = await fetch(`${origin}/api/notify`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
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
        const rule = await pb.collection('notification_rules').getFirstListItem(`slug="${slug}"`, { requestKey: null }).catch(() => null);
        if (!rule) {
            console.warn('[sendFromRule] ❌ Regula nu există în PocketBase:', slug);
            return;
        }
        if (!rule.active) {
            console.warn('[sendFromRule] ⚠️ Regula există dar e dezactivată:', slug);
            return;
        }
        console.log('[sendFromRule] ✅ Regulă găsită și activă:', slug, 'recipients_config:', (rule as any).recipients_config, 'recipients (vechi):', (rule as any).recipients);

        const template = rule.template || '';
        let message = template;
        Object.keys(payload).forEach(key => {
            message = message.replace(new RegExp(`\\{${key}\\}`, 'g'), payload[key] ?? '?');
        });

        let userIds: string[] = [...(context.extraUserIds || [])];
        
        // Verifică dacă există recipients_config (noul format flexibil)
        let recipientsConfig = (rule as any).recipients_config as RecipientsConfig | undefined;
        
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
                    const aprovUsers = await pb.collection('users').getFullList({ 
                        filter: 'roluri ?~ "aprovizionare"', 
                        fields: 'id',
                        requestKey: null
                    }).catch(() => ({ items: [] }));
                    (aprovUsers as any).items?.forEach((u: any) => { if (u.id) ids.add(u.id); });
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
            const recipientsType = (rule as any).recipients || 'agent';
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
        const rule = await pb.collection('notification_rules').getFirstListItem(`slug="${eventSlug}"`, { requestKey: null }).catch(() => null);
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
        headers: { 'Content-Type': 'application/json' },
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
        const filter = tagNames.map(t => `nume="${String(t)}"`).join(' || ');
        const tagsRes = await pb.collection('global_tags').getFullList({ expand: 'linked_operators', filter, requestKey: null }).catch(() => ({ items: [] }));
        const items = (tagsRes as any).items || [];
        for (const tag of items) {
            if (tag.expand?.linked_operators) {
                const ops = Array.isArray(tag.expand.linked_operators) ? tag.expand.linked_operators : [tag.expand.linked_operators];
                ops.forEach((op: any) => { if (op?.id) ids.add(op.id); });
            }
        }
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
        const rules = await pb.collection('status_notification_rules').getFullList({
            filter: 'active = true',
            requestKey: null
        }).catch((e) => { console.error('[status_notification_rules]', e); return []; }) as any[];
        const link = `/comenzi/${comandaId}`;
        const statusNume = payload.status || newStatusSlug;
        const titlu = payload.titlu ?? '';
        const client = payload.client ?? '';
        for (const rule of rules) {
            const slugs: string[] = Array.isArray(rule.status_slugs) ? rule.status_slugs : [];
            if (!slugs.includes(newStatusSlug)) continue;
            const userIds: string[] = Array.isArray(rule.user_ids) ? rule.user_ids : [];
            if (userIds.length === 0) continue;
            let message = (rule.template || 'Comandă {titlu} – status: {status}')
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
                } catch (err: any) {
                    console.error('[sendStatusNotificationRules] Eroare creare notificare pentru user', uid, err?.status, err?.message || err);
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
        const allAlerts = await pb.collection('material_stock_alerts').getFullList({
            requestKey: null
        }).catch((e) => { console.error('[material_stock_alerts] getFullList', e); return []; }) as any[];
        const activeAlerts = allAlerts.filter((a: any) => a.active === true || a.active === 'true');
        if (isDev) console.log('[checkMaterialStockAlerts] allAlerts count', allAlerts.length, 'active', activeAlerts.length, 'materialId', materialId, 'totalStock', totalStockInUnit);
        const alerts = activeAlerts.filter((a: any) => (a.material_id?.id ?? a.material_id) === materialId);
        if (isDev) console.log('[checkMaterialStockAlerts] alerts for this material', alerts.length, alerts.map((a: any) => ({ prag_min: a.prag_min, notify_user_ids: a.notify_user_ids })));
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
                } catch (err: any) {
                    console.error('[checkMaterialStockAlerts] Eroare creare notificare pentru user', uid, err?.status, err?.message || err);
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
        const order = await pb.collection('comenzi').getOne(targetId, { expand: 'agent_vanzari_ref', requestKey: null }).catch(() => null);
        if (!order) return;

        const agentRef = order.agent_vanzari_ref;
        let userIds: string[] = [];
        if (agentRef) {
            const agentId = typeof agentRef === 'string' ? agentRef : (agentRef as any).id;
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
