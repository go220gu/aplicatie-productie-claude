import { diagnosticRoute } from '@/lib/server/diagnosticRoute';

export const GET = diagnosticRoute('rules', async pb => {
  const chatMesajRule = await pb.collection('notification_rules')
    .getFirstListItem('slug="chat_mesaj"')
    .catch(error => { if (error?.status === 404) return null; throw error; });

  if (!chatMesajRule) {
    return {
      ok: false,
      problem: '❌ Regula chat_mesaj NU EXISTĂ în PocketBase!',
      solution: 'Trebuie adăugată manual sau prin seed.'
    };
  }

  if (!chatMesajRule.active) {
    return {
      ok: false,
      problem: `⚠️ Regula chat_mesaj EXISTĂ dar e DEZACTIVATĂ (active: ${chatMesajRule.active})`,
      rule: chatMesajRule,
      solution: 'Activează regula din PocketBase Admin → notification_rules → chat_mesaj → active = true'
    };
  }

  return {
    ok: true,
    message: '✅ Regula chat_mesaj există și e ACTIVĂ!',
    rule: chatMesajRule
  };
});
