import { NextResponse } from 'next/server';
import PocketBase from 'pocketbase';

export async function POST(request: Request) {
  try {
    const { comandaId } = await request.json();
    
    const pb = new PocketBase(process.env.NEXT_PUBLIC_POCKETBASE_URL);
    await pb.admins.authWithPassword(
      process.env.POCKETBASE_ADMIN_EMAIL!,
      process.env.POCKETBASE_ADMIN_PASSWORD!
    );

    // 1. Obține comanda
    const comanda = await pb.collection('comenzi').getOne(comandaId);
    const planificare = (comanda as any).planificare_resurse || {};
    const tagsPersoane = (comanda as any).tags_persoane || [];

    // 2. Extrage chei și nume
    const machineKeys = Object.keys(planificare);
    const machineNames = machineKeys.map(key => key.split('_')[0]);

    // 3. Obține TOATE tag-urile pentru comparație
    const allTags = await pb.collection('global_tags').getFullList({ 
      expand: 'linked_operators',
      fields: 'id,nume,linked_operators'
    });

    // 4. Încearcă să găsească match-uri
    const matchResults = machineKeys.map(key => {
      const extractedName = key.split('_')[0];
      const exactMatch = allTags.find((t: any) => t.nume === extractedName);
      const caseInsensitiveMatch = allTags.find((t: any) => 
        t.nume.toLowerCase() === extractedName.toLowerCase()
      );
      const containsMatch = allTags.find((t: any) => 
        t.nume.toLowerCase().includes(extractedName.toLowerCase()) || 
        extractedName.toLowerCase().includes(t.nume.toLowerCase())
      );

      return {
        planificareKey: key,
        extractedName,
        exactMatch: exactMatch ? (exactMatch as any).nume : null,
        caseInsensitiveMatch: caseInsensitiveMatch ? (caseInsensitiveMatch as any).nume : null,
        containsMatch: containsMatch ? (containsMatch as any).nume : null
      };
    });

    // 5. Info despre tags_persoane
    const tagsPersoaneInfo = tagsPersoane.map((tagName: string) => {
      const tagObj = allTags.find((t: any) => t.nume === tagName);
      return {
        tagName,
        exists: !!tagObj,
        hasLinkedOperators: tagObj ? !!(tagObj as any).expand?.linked_operators : false,
        linkedOperatorsCount: tagObj && (tagObj as any).expand?.linked_operators 
          ? (Array.isArray((tagObj as any).expand.linked_operators) 
            ? (tagObj as any).expand.linked_operators.length 
            : 1)
          : 0
      };
    });

    return NextResponse.json({
      ok: true,
      planificare_resurse: planificare,
      machineKeys,
      machineNames,
      tags_persoane: tagsPersoane,
      allGlobalTagsNames: allTags.map((t: any) => t.nume),
      matchResults,
      tagsPersoaneInfo,
      summary: {
        totalUtilajePlanificare: machineKeys.length,
        totalGlobalTags: allTags.length,
        exactMatches: matchResults.filter(m => m.exactMatch).length,
        caseInsensitiveMatches: matchResults.filter(m => m.caseInsensitiveMatch).length,
        containsMatches: matchResults.filter(m => m.containsMatch).length,
        problem: matchResults.filter(m => m.exactMatch).length === 0 
          ? '❌ NICIUN EXACT MATCH! Numele din planificare ≠ numele din global_tags'
          : '✅ Sunt exact matches'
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
