import { NextResponse } from 'next/server';

export async function POST(request: Request) {
    try {
        const { id } = await request.json();
        
        // Trimitem un semnal către PocketBase făcând un update minor 
        // (de exemplu, actualizăm un timestamp sau forțăm un "touch")
        // Asta va declanșa hook-ul onRecordAfterUpdateSuccess din main.pb.js
        
        const base = (process.env.NEXT_PUBLIC_POCKETBASE_URL || 'https://tough-scallop.pikapod.net').trim();
        const url = base.startsWith('http') ? base : 'https://' + base.replace(/^\/+/, '');
        const res = await fetch(`${url}/_/api/collections/comenzi/records/${id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ forta_update: new Date().toISOString() }) // un camp dummy sau pur si simplu resalvare
        });

        if (res.ok) return NextResponse.json({ success: true });
        return NextResponse.json({ error: 'Eroare la comunicarea cu serverul' }, { status: 500 });
    } catch (error) {
        return NextResponse.json({ error: 'Eroare server' }, { status: 500 });
    }
}