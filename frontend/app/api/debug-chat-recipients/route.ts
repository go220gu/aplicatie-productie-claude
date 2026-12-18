import { NextResponse } from 'next/server';
import PocketBase from 'pocketbase';
import { getRecipientIdsForOrder } from '@/lib/notifications';

export async function POST(request: Request) {
  try {
    const { comandaId } = await request.json();
    
    if (!comandaId) {
      return NextResponse.json({ ok: false, error: 'Lipsește comandaId' }, { status: 400 });
    }

    const pb = new PocketBase(process.env.NEXT_PUBLIC_POCKETBASE_URL);
    await pb.admins.authWithPassword(
      process.env.POCKETBASE_ADMIN_EMAIL!,
      process.env.POCKETBASE_ADMIN_PASSWORD!
    );

    // Citește comanda
    const comanda = await pb.collection('comenzi').getOne(comandaId, {
      expand: 'agent_vanzari_ref,agent_vanzari_ref.user_account'
    });

    // Calculează destinatarii pentru regula chat_mesaj (persoane_comanda_cu_aprovizionare)
    const recipients = await getRecipientIdsForOrder(comandaId, 'persoane_comanda_cu_aprovizionare');

    // Obține detalii useri
    const usersDetails = await Promise.all(
      recipients.map(async (userId) => {
        try {
          const user = await pb.collection('users').getOne(userId, { fields: 'id,email,nume_complet,name,roluri' });
          return {
            id: user.id,
            email: user.email,
            nume: (user as any).nume_complet || (user as any).name || user.email,
            roluri: (user as any).roluri || []
          };
        } catch {
          return { id: userId, email: '???', nume: '???', roluri: [] };
        }
      })
    );

    return NextResponse.json({
      ok: true,
      comandaId,
      comandaTitlu: (comanda as any).titlu,
      comandaClient: (comanda as any).client,
      planificare_resurse: (comanda as any).planificare_resurse || {},
      tags_persoane: (comanda as any).tags_persoane || [],
      totalRecipients: recipients.length,
      recipientIds: recipients,
      recipientDetails: usersDetails
    });

  } catch (error: any) {
    return NextResponse.json({
      ok: false,
      error: error.message
    }, { status: 500 });
  }
}
