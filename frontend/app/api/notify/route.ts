import { NextResponse } from 'next/server';
import PocketBase from 'pocketbase';

// SERVER-SIDE: Creare notificări cu acces admin la PocketBase
export async function POST(request: Request) {
  if (process.env.NOTIFICATIONS_V2_ENABLED === 'true') return NextResponse.json({ error: 'Endpoint retras. Foloseste centrul nou de notificari.' }, { status: 410 });
  try {
    const { slug, payload, context } = await request.json();
    
    const pb = new PocketBase(process.env.NEXT_PUBLIC_POCKETBASE_URL);
    await pb.admins.authWithPassword(
      process.env.POCKETBASE_ADMIN_EMAIL!,
      process.env.POCKETBASE_ADMIN_PASSWORD!
    );

    // 1. Găsește regula
    const rule = await pb.collection('notification_rules')
      .getFirstListItem(`slug="${slug}"`, { requestKey: null })
      .catch(() => null);

    if (!rule || !rule.active) {
      console.log('[API notify] Regulă inactivă sau inexistentă:', slug);
      return NextResponse.json({ ok: false, error: 'Rule not found or inactive' });
    }

    // 2. Construiește mesajul
    let message = rule.template || '';
    Object.keys(payload).forEach(key => {
      message = message.replace(new RegExp(`\\{${key}\\}`, 'g'), payload[key] ?? '?');
    });

    // 3. Calculează destinatarii
    const userIds = new Set<string>();
    const recipientsConfig = (rule as any).recipients_config;

    if (recipientsConfig && typeof recipientsConfig === 'object' && Object.keys(recipientsConfig).length > 0) {
      console.log('[API notify] Folosesc recipients_config:', recipientsConfig);
      
      if (context.comandaId) {
        const order = await pb.collection('comenzi').getOne(context.comandaId, {
          expand: 'agent_vanzari_ref,agent_vanzari_ref.user_account',
          requestKey: null
        });

        // Agent
        if (recipientsConfig.agent) {
          const agentRef = order.agent_vanzari_ref;
          let uid = null;
          if (agentRef && typeof agentRef === 'object' && 'user_account' in agentRef) {
            const ua = (agentRef as any).user_account;
            uid = typeof ua === 'object' && ua?.id ? ua.id : (ua || null);
          } else if (typeof agentRef === 'string') {
            const agentRow = await pb.collection('agenti_vanzari').getOne(agentRef, { fields: 'user_account' }).catch(() => null);
            uid = agentRow?.user_account || null;
          }
          if (uid) userIds.add(uid);
        }

        // Operatori din tags_persoane
        if (recipientsConfig.operators || recipientsConfig.toti_din_comanda) {
          const tagsPersoane = order.tags_persoane || [];
          const allTags = await pb.collection('global_tags').getFullList({ fields: 'nume,user_associated', requestKey: null });
          
          for (const tagName of tagsPersoane) {
            const tagObj = allTags.find((t: any) => t.nume === tagName);
            if (tagObj && tagObj.user_associated) {
              userIds.add(tagObj.user_associated);
            }
          }
        }

        // Agent pentru toti_din_comanda
        if (recipientsConfig.toti_din_comanda) {
          const agentRef = order.agent_vanzari_ref;
          let uid = null;
          if (agentRef && typeof agentRef === 'object' && 'user_account' in agentRef) {
            const ua = (agentRef as any).user_account;
            uid = typeof ua === 'object' && ua?.id ? ua.id : (ua || null);
          } else if (typeof agentRef === 'string') {
            const agentRow = await pb.collection('agenti_vanzari').getOne(agentRef, { fields: 'user_account', requestKey: null }).catch(() => null);
            uid = agentRow?.user_account || null;
          }
          if (uid) userIds.add(uid);
        }

        // Aprovizionare
        if (recipientsConfig.aprovizionare) {
          const aprovUsers = await pb.collection('users').getFullList({ filter: 'roluri ?~ "aprovizionare"', fields: 'id', requestKey: null });
          aprovUsers.forEach((u: any) => { if (u.id) userIds.add(u.id); });
        }

        // Admins
        if (recipientsConfig.admins) {
          const admins = await pb.collection('users').getFullList({ filter: 'roluri ?~ "admin"', fields: 'id', requestKey: null });
          admins.forEach((u: any) => { if (u.id) userIds.add(u.id); });
        }

        // Toți userii
        if (recipientsConfig.toti_userii) {
          const allUsers = await pb.collection('users').getFullList({ fields: 'id', requestKey: null });
          allUsers.forEach((u: any) => { if (u.id) userIds.add(u.id); });
        }
      }

      // Custom users
      if (recipientsConfig.custom_users && Array.isArray(recipientsConfig.custom_users)) {
        recipientsConfig.custom_users.forEach((id: string) => userIds.add(id));
      }
    } else {
      // Fallback la recipients vechi
      console.log('[API notify] Folosesc recipients (vechi):', (rule as any).recipients);
      // TODO: implementează logica veche dacă e necesar
    }

    // Extra user IDs
    if (context.extraUserIds && Array.isArray(context.extraUserIds)) {
      context.extraUserIds.forEach((id: string) => userIds.add(id));
    }

    const finalUserIds = Array.from(userIds);
    console.log('[API notify] Total destinatari:', finalUserIds.length);

    if (finalUserIds.length === 0) {
      console.warn('[API notify] ❌ NICIUN DESTINATAR!');
      return NextResponse.json({ ok: false, error: 'No recipients found' });
    }

    // 4. Crează notificări
    const link = context.link || (context.comandaId ? `/comenzi/${context.comandaId}` : '#');
    const iconEmoji = getIconForSlug(slug);
    const displayText = (iconEmoji ? iconEmoji + ' ' : '') + message;

    await Promise.all(finalUserIds.map(uid =>
      pb.collection('notificari').create({
        user_id: uid,
        text: displayText,
        link,
        citit: false,
        tip: 'info'
      }, { requestKey: null })
    ));

    console.log('[API notify] ✅ Notificări create!');

    // 5. Trimite push
    console.log('[API notify] 📤 Trimit push pentru', finalUserIds.length, 'useri...');
    const pushPayload = {
      notifications: finalUserIds.map(userId => ({ userId, text: displayText, link }))
    };
    console.log('[API notify] Push payload:', JSON.stringify(pushPayload, null, 2));
    
    const pushRes = await fetch(`${process.env.NEXT_PUBLIC_APP_URL || 'https://go220gu.com'}/api/push-send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(pushPayload)
    }).catch(err => {
      console.error('[API notify] ❌ Push send failed (fetch error):', err);
      return null;
    });

    if (pushRes) {
      const pushData = await pushRes.json();
      console.log('[API notify] 📬 Push response:', pushData);
      if (pushData.ok && pushData.sent > 0) {
        console.log('[API notify] ✅ Push trimis cu succes:', pushData.sent, 'notificări');
      } else {
        console.warn('[API notify] ⚠️ Push nu s-a trimis:', pushData.error || 'unknown');
      }
    }

    return NextResponse.json({ 
      ok: true, 
      recipientCount: finalUserIds.length,
      recipients: finalUserIds
    });

  } catch (error: any) {
    console.error('[API notify] EROARE:', error);
    return NextResponse.json({
      ok: false,
      error: error.message,
      stack: error.stack
    }, { status: 500 });
  }
}

function getIconForSlug(slug: string): string {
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
