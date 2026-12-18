import { NextResponse } from 'next/server';
import PocketBase from 'pocketbase';

export async function POST(request: Request) {
  if (process.env.NOTIFICATIONS_V2_ENABLED === 'true') return NextResponse.json({ error: 'Endpoint retras. Foloseste centrul nou de notificari.' }, { status: 410 });
  try {
    const { comandaId } = await request.json();
    
    const pb = new PocketBase(process.env.NEXT_PUBLIC_POCKETBASE_URL);
    await pb.admins.authWithPassword(
      process.env.POCKETBASE_ADMIN_EMAIL!,
      process.env.POCKETBASE_ADMIN_PASSWORD!
    );

    // 1. Citește comanda
    const order = await pb.collection('comenzi').getOne(comandaId, {
      expand: 'agent_vanzari_ref,agent_vanzari_ref.user_account'
    });

    const tagsPersoane = order.tags_persoane || [];
    
    // 2. Citește toate tag-urile
    const allTags = await pb.collection('global_tags').getFullList({ 
      fields: 'nume,user_associated,tip' 
    });

    // 3. Găsește agent
    const agentRef = order.agent_vanzari_ref;
    let agentUserId = null;
    
    if (agentRef && typeof agentRef === 'object' && 'user_account' in agentRef) {
      const ua = (agentRef as any).user_account;
      agentUserId = typeof ua === 'object' && ua?.id ? ua.id : (ua || null);
    } else if (typeof agentRef === 'string') {
      const agentRow = await pb.collection('agenti_vanzari').getOne(agentRef, { fields: 'user_account' }).catch(() => null);
      agentUserId = agentRow?.user_account || null;
    }

    // 4. Match tags cu useri
    const tagsInfo = [];
    const foundUserIds = new Set<string>();
    
    if (agentUserId) foundUserIds.add(agentUserId);
    
    for (const tagName of tagsPersoane) {
      const tagObj = allTags.find((t: any) => t.nume === tagName);
      
      if (!tagObj) {
        tagsInfo.push({
          tagName,
          exists: false,
          user_associated: null,
          tip: null,
          problem: '❌ Tag NU EXISTĂ în global_tags'
        });
        continue;
      }
      
      if (!tagObj.user_associated) {
        tagsInfo.push({
          tagName,
          exists: true,
          user_associated: null,
          tip: (tagObj as any).tip,
          problem: '⚠️ Tag FĂRĂ user_associated (nu e setat în Tag Mapping)'
        });
        continue;
      }
      
      foundUserIds.add(tagObj.user_associated);
      tagsInfo.push({
        tagName,
        exists: true,
        user_associated: tagObj.user_associated,
        tip: (tagObj as any).tip,
        problem: null
      });
    }

    // 5. Obține detalii useri
    const usersDetails = await Promise.all(
      Array.from(foundUserIds).map(async (userId) => {
        try {
          const user = await pb.collection('users').getOne(userId, { 
            fields: 'id,email,nume_complet,name' 
          });
          return {
            id: user.id,
            email: user.email,
            nume: (user as any).nume_complet || (user as any).name || user.email
          };
        } catch {
          return { id: userId, email: '???', nume: '???' };
        }
      })
    );

    return NextResponse.json({
      ok: true,
      comandaId,
      comandaTitlu: (order as any).titlu,
      agentUserId,
      agentStatus: agentUserId ? '✅ Agent găsit' : '❌ Agent lipsă sau fără user_account',
      tags_persoane: tagsPersoane,
      tagsInfo,
      totalRecipients: foundUserIds.size,
      recipientDetails: usersDetails,
      summary: {
        totalTags: tagsPersoane.length,
        tagsGasite: tagsInfo.filter(t => t.exists).length,
        tagsLipsa: tagsInfo.filter(t => !t.exists).length,
        tagsFaraUser: tagsInfo.filter(t => t.exists && !t.user_associated).length,
        tagsCorect: tagsInfo.filter(t => t.exists && t.user_associated).length
      }
    });

  } catch (error: any) {
    return NextResponse.json({
      ok: false,
      error: error.message,
      stack: error.stack
    }, { status: 500 });
  }
}
