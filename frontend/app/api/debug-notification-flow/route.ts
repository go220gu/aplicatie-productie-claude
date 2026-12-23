import { diagnosticRoute, findTag, type DiagnosticOrder, type DiagnosticUser, type DiagnosticTag } from '@/lib/server/diagnosticRoute';

export const POST = diagnosticRoute('notification-flow', async (pb, { comandaId }) => {
  // 1. Citește comanda
  const order = await pb.collection('comenzi').getOne<DiagnosticOrder>(comandaId, {
    expand: 'agent_vanzari_ref,agent_vanzari_ref.user_account'
  });

  const tagsPersoane = order.tags_persoane || [];

  // 2. Citește toate tag-urile
  const allTags = await pb.collection('global_tags').getFullList<DiagnosticTag>({
    fields: 'id,nume,user_associated,tip'
  });

  // 3. Găsește agent
  const agentRef = order.agent_vanzari_ref;
  let agentUserId: string | null = null;

  if (agentRef && typeof agentRef === 'object' && 'user_account' in agentRef) {
    const ua = agentRef.user_account;
    agentUserId = typeof ua === 'string' ? ua : ua?.id || null;
  } else if (typeof agentRef === 'string') {
    const agentRow = await pb.collection('agenti_vanzari').getOne<{ user_account?: string }>(agentRef, { fields: 'user_account' }).catch(() => null);
    agentUserId = agentRow?.user_account || null;
  }

  // 4. Match tags cu useri
  const tagsInfo = [];
  const foundUserIds = new Set<string>();

  if (agentUserId) foundUserIds.add(agentUserId);

  for (const tagName of tagsPersoane) {
    const tagObj = findTag(allTags, tagName);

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
        tip: tagObj.tip,
        problem: '⚠️ Tag FĂRĂ user_associated (nu e setat în Tag Mapping)'
      });
      continue;
    }

    foundUserIds.add(tagObj.user_associated);
    tagsInfo.push({
      tagName,
      exists: true,
      user_associated: tagObj.user_associated,
      tip: tagObj.tip,
      problem: null
    });
  }

  // 5. Obține detalii useri
  const usersDetails = await Promise.all(
    Array.from(foundUserIds).map(async (userId) => {
      try {
        const user = await pb.collection('users').getOne<DiagnosticUser>(userId, {
          fields: 'id,email,nume_complet,name'
        });
        return {
          id: user.id,
          email: user.email,
          nume: user.nume_complet || user.name || user.email
        };
      } catch {
        return { id: userId, email: '???', nume: '???' };
      }
    })
  );

  return {
    ok: true,
    comandaId,
    comandaTitlu: order.titlu,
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
  };
});
