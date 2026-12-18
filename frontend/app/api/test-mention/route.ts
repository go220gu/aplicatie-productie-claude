import { NextResponse } from 'next/server';
import PocketBase from 'pocketbase';

export async function POST(request: Request) {
  try {
    const { mesaj } = await request.json();
    
    const pb = new PocketBase(process.env.NEXT_PUBLIC_POCKETBASE_URL);
    await pb.admins.authWithPassword(
      process.env.POCKETBASE_ADMIN_EMAIL!,
      process.env.POCKETBASE_ADMIN_PASSWORD!
    );

    // Obține toți userii
    const users = await pb.collection('users').getFullList();

    // Detectează userii menționați (logica din ChatComanda.tsx)
    const mentionedUsers = users.filter(u => {
      const nameToSearch = (u as any).name || (u as any).nume_complet || u.email;
      return nameToSearch && mesaj.includes(`@${nameToSearch}`);
    });

    // Verifică regula comanda_mention
    const rule = await pb.collection('notification_rules')
      .getFirstListItem('slug="comanda_mention"')
      .catch(() => null);

    return NextResponse.json({
      ok: true,
      mesaj,
      totalUsers: users.length,
      mentionedUsers: mentionedUsers.map(u => ({
        id: u.id,
        email: u.email,
        nume_complet: (u as any).nume_complet,
        name: (u as any).name,
        matchedWith: (u as any).name || (u as any).nume_complet || u.email
      })),
      totalMentioned: mentionedUsers.length,
      rule: rule ? {
        active: rule.active,
        template: rule.template,
        recipients: (rule as any).recipients
      } : null,
      ruleExists: !!rule,
      ruleActive: rule?.active || false
    });

  } catch (error: any) {
    return NextResponse.json({
      ok: false,
      error: error.message
    }, { status: 500 });
  }
}
