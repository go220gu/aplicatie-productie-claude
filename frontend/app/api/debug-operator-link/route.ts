import { NextResponse } from 'next/server';
import PocketBase from 'pocketbase';

export async function POST(request: Request) {
  try {
    const { comandaId, operatorEmail } = await request.json();
    
    const pb = new PocketBase(process.env.NEXT_PUBLIC_POCKETBASE_URL);
    await pb.admins.authWithPassword(
      process.env.POCKETBASE_ADMIN_EMAIL!,
      process.env.POCKETBASE_ADMIN_PASSWORD!
    );

    // 1. Găsește user-ul operator
    const operator = await pb.collection('users').getFirstListItem(`email="${operatorEmail}"`).catch(() => null);
    if (!operator) {
      return NextResponse.json({ ok: false, error: `User ${operatorEmail} nu există!` });
    }

    // 2. Citește comanda
    const comanda = await pb.collection('comenzi').getOne(comandaId);
    const planificare = (comanda as any).planificare_resurse || {};
    const tagsPersoane = (comanda as any).tags_persoane || [];
    const machineKeys = Object.keys(planificare);

    // 3. Extrage numele utilajelor
    const machineNames = machineKeys.map(key => key.split('_')[0]);

    // 4. Citește toate tag-urile relevante
    const allTags = await pb.collection('global_tags').getFullList({ expand: 'linked_operators' });

    // 5. Verifică fiecare utilaj
    const machineTagsInfo = [];
    for (const machineName of machineNames) {
      const tagObj = allTags.find((t: any) => t.nume === machineName);
      
      if (!tagObj) {
        machineTagsInfo.push({
          utilaj: machineName,
          tagExists: false,
          linkedOperators: [],
          operatorLinked: false
        });
        continue;
      }

      const linkedOps = tagObj.expand?.linked_operators;
      const opsArray = linkedOps ? (Array.isArray(linkedOps) ? linkedOps : [linkedOps]) : [];
      const operatorIds = opsArray.map((op: any) => op.id);
      const operatorNames = opsArray.map((op: any) => (op as any).nume_complet || (op as any).name || (op as any).email);

      machineTagsInfo.push({
        utilaj: machineName,
        tagExists: true,
        tagId: (tagObj as any).id,
        linkedOperatorIds: operatorIds,
        linkedOperatorNames: operatorNames,
        operatorLinked: operatorIds.includes(operator.id)
      });
    }

    // 6. Verifică tags_persoane
    const tagsPersoaneInfo = [];
    for (const tagName of tagsPersoane) {
      const tagObj = allTags.find((t: any) => t.nume === tagName);
      
      if (!tagObj) {
        tagsPersoaneInfo.push({
          tag: tagName,
          tagExists: false,
          linkedOperators: [],
          operatorLinked: false
        });
        continue;
      }

      const linkedOps = tagObj.expand?.linked_operators;
      const opsArray = linkedOps ? (Array.isArray(linkedOps) ? linkedOps : [linkedOps]) : [];
      const operatorIds = opsArray.map((op: any) => op.id);
      const operatorNames = opsArray.map((op: any) => (op as any).nume_complet || (op as any).name || (op as any).email);

      tagsPersoaneInfo.push({
        tag: tagName,
        tagExists: true,
        tagId: (tagObj as any).id,
        linkedOperatorIds: operatorIds,
        linkedOperatorNames: operatorNames,
        operatorLinked: operatorIds.includes(operator.id)
      });
    }

    return NextResponse.json({
      ok: true,
      operator: {
        id: operator.id,
        email: operator.email,
        nume: (operator as any).nume_complet || (operator as any).name || operator.email
      },
      comanda: {
        id: comandaId,
        titlu: (comanda as any).titlu,
        machineKeys: machineKeys,
        machineNames: machineNames,
        tags_persoane: tagsPersoane
      },
      machineTagsInfo,
      tagsPersoaneInfo,
      summary: {
        totalUtilaje: machineNames.length,
        utilizeLegateCorect: machineTagsInfo.filter(m => m.operatorLinked).length,
        totalTagsPersoane: tagsPersoane.length,
        tagsPersoaneLegateCorrct: tagsPersoaneInfo.filter(t => t.operatorLinked).length,
        operatorArPrimeaNotificari: machineTagsInfo.some(m => m.operatorLinked) || tagsPersoaneInfo.some(t => t.operatorLinked)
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
