import { NextResponse } from 'next/server';
import PocketBase from 'pocketbase';
import { getRecipientIdsForOrder } from '@/lib/notifications';

export async function POST(request: Request) {
  if (process.env.NOTIFICATIONS_V2_ENABLED === 'true') return NextResponse.json({ error: 'Endpoint retras. Foloseste centrul nou de notificari.' }, { status: 410 });
  try {
    const { comandaId, recipientsType } = await request.json();
    
    const pb = new PocketBase(process.env.NEXT_PUBLIC_POCKETBASE_URL);
    await pb.admins.authWithPassword(
      process.env.POCKETBASE_ADMIN_EMAIL!,
      process.env.POCKETBASE_ADMIN_PASSWORD!
    );

    console.log('[Test Send] Calculez destinatari pentru comandă:', comandaId, 'tip:', recipientsType);

    // Obține comanda
    const comanda = await pb.collection('comenzi').getOne(comandaId, {
      expand: 'agent_vanzari_ref,agent_vanzari_ref.user_account'
    });

    console.log('[Test Send] Comandă:', {
      titlu: (comanda as any).titlu,
      planificare_resurse: (comanda as any).planificare_resurse,
      tags_persoane: (comanda as any).tags_persoane,
      agent_ref: (comanda as any).agent_vanzari_ref
    });

    // Calculează destinatarii
    const userIds = await getRecipientIdsForOrder(comandaId, recipientsType);

    console.log('[Test Send] UserIds calculați:', userIds);

    // Obține detalii useri
    const usersDetails = await Promise.all(
      userIds.map(async (userId) => {
        try {
          const user = await pb.collection('users').getOne(userId, { fields: 'id,email,nume_complet,name' });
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

    console.log('[Test Send] Useri găsiți:', usersDetails);

    // Verifică dacă Gabriel e în listă
    const gabrielInList = usersDetails.some(u => u.email === 'necula.gabriel@flashproduction.ro');

    return NextResponse.json({
      ok: true,
      comandaId,
      recipientsType,
      totalRecipients: userIds.length,
      recipients: usersDetails,
      gabrielInList,
      message: gabrielInList 
        ? '✅ Gabriel AR primi notificarea!' 
        : '❌ Gabriel NU e în lista de destinatari!'
    });

  } catch (error: any) {
    console.error('[Test Send] Eroare:', error);
    return NextResponse.json({
      ok: false,
      error: error.message,
      stack: error.stack
    }, { status: 500 });
  }
}
