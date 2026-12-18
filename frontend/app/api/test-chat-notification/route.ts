import { NextResponse } from 'next/server';
import PocketBase from 'pocketbase';

export async function POST(request: Request) {
  if (process.env.NOTIFICATIONS_V2_ENABLED === 'true') return NextResponse.json({ error: 'Endpoint retras. Foloseste centrul nou de notificari.' }, { status: 410 });
  try {
    const { comandaId } = await request.json();
    
    if (!comandaId) {
      return NextResponse.json({ error: 'comandaId required' }, { status: 400 });
    }

    const pb = new PocketBase(process.env.NEXT_PUBLIC_POCKETBASE_URL);
    await pb.admins.authWithPassword(
      process.env.POCKETBASE_ADMIN_EMAIL!,
      process.env.POCKETBASE_ADMIN_PASSWORD!
    );

    // 1. Verifică regula
    const rule = await pb.collection('notification_rules')
      .getFirstListItem(`slug="chat_mesaj"`, { requestKey: null })
      .catch(() => null);

    if (!rule) {
      return NextResponse.json({ error: 'Regula chat_mesaj nu există' }, { status: 404 });
    }

    console.log('[Test Chat] Regula găsită:', {
      active: rule.active,
      recipients_config: (rule as any).recipients_config,
      recipients: (rule as any).recipients,
      template: rule.template
    });

    if (!rule.active) {
      return NextResponse.json({ error: 'Regula chat_mesaj e dezactivată' }, { status: 400 });
    }

    // 2. Obține comanda
    const order = await pb.collection('comenzi').getOne(comandaId, {
      expand: 'agent_vanzari_ref,agent_vanzari_ref.user_account',
      requestKey: null
    });

    console.log('[Test Chat] Comanda:', {
      titlu: order.titlu,
      agent: order.agent_vanzari_ref,
      tags_persoane: order.tags_persoane
    });

    // 3. Calculează destinatarii
    const userIds = new Set<string>();
    const recipientsConfig = (rule as any).recipients_config;

    console.log('[Test Chat] recipients_config type:', typeof recipientsConfig);
    console.log('[Test Chat] recipients_config value:', JSON.stringify(recipientsConfig, null, 2));

    if (recipientsConfig && typeof recipientsConfig === 'object') {
      // Agent
      if (recipientsConfig.agent || recipientsConfig.toti_din_comanda) {
        const agentRef = order.agent_vanzari_ref;
        let uid = null;
        if (agentRef && typeof agentRef === 'object' && 'user_account' in agentRef) {
          const ua = (agentRef as any).user_account;
          uid = typeof ua === 'object' && ua?.id ? ua.id : (ua || null);
        } else if (typeof agentRef === 'string') {
          const agentRow = await pb.collection('agenti_vanzari').getOne(agentRef, { fields: 'user_account', requestKey: null }).catch(() => null);
          uid = agentRow?.user_account || null;
        }
        if (uid) {
          console.log('[Test Chat] ✅ Agent găsit:', uid);
          userIds.add(uid);
        } else {
          console.log('[Test Chat] ⚠️ Agent nu are user_account');
        }
      }

      // Operatori din tags_persoane
      if (recipientsConfig.operators || recipientsConfig.toti_din_comanda) {
        const tagsPersoane = order.tags_persoane || [];
        console.log('[Test Chat] Tags persoane:', tagsPersoane);
        
        const allTags = await pb.collection('global_tags').getFullList({ fields: 'nume,user_associated', requestKey: null });
        console.log('[Test Chat] Total tags din global_tags:', allTags.length);
        
        for (const tagName of tagsPersoane) {
          const tagObj = allTags.find((t: any) => t.nume === tagName);
          if (tagObj && tagObj.user_associated) {
            console.log('[Test Chat] ✅ Tag:', tagName, '→ User:', tagObj.user_associated);
            userIds.add(tagObj.user_associated);
          } else {
            console.log('[Test Chat] ⚠️ Tag fără user:', tagName);
          }
        }
      }
    } else {
      console.log('[Test Chat] ❌ recipients_config nu e obiect valid');
    }

    const finalUserIds = Array.from(userIds);
    console.log('[Test Chat] 📊 Total destinatari:', finalUserIds.length);

    return NextResponse.json({
      ok: true,
      rule: {
        active: rule.active,
        recipients_config: recipientsConfig,
        template: rule.template
      },
      order: {
        titlu: order.titlu,
        agent: order.agent_vanzari_ref,
        tags_persoane: order.tags_persoane
      },
      recipients: finalUserIds,
      recipientCount: finalUserIds.length
    });

  } catch (error: any) {
    console.error('[Test Chat] EROARE:', error);
    return NextResponse.json({
      ok: false,
      error: error.message,
      stack: error.stack
    }, { status: 500 });
  }
}
