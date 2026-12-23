import { diagnosticRoute, findTag, linkedTags, plannedMachine, type DiagnosticOrder, type DiagnosticTag } from '@/lib/server/diagnosticRoute';

export const POST = diagnosticRoute('planificare', async (pb, { comandaId }) => {
  // 1. Obține comanda
  const comanda = await pb.collection('comenzi').getOne<DiagnosticOrder>(comandaId);
  const planificare = comanda.planificare_resurse || {};
  const tagsPersoane = comanda.tags_persoane || [];

  // 2. Extrage chei și nume
  const machineKeys = Object.keys(planificare);

  // 3. Obține TOATE tag-urile pentru comparație
  const allTags = await pb.collection('global_tags').getFullList<DiagnosticTag>({
    fields: 'id,nume,tip,linked_operators'
  });

  const machineNames = machineKeys.map(key => plannedMachine(key, allTags));

  // 4. Încearcă să găsească match-uri
  const matchResults = machineKeys.map((key, index) => {
    const extractedName = machineNames[index];
    const exactMatch = allTags.find((t) => t.nume === extractedName);
    const caseInsensitiveMatch = allTags.find((t) =>
      t.nume.toLowerCase() === extractedName.toLowerCase()
    );
    const containsMatch = allTags.find((t) =>
      t.nume.toLowerCase().includes(extractedName.toLowerCase()) ||
      extractedName.toLowerCase().includes(t.nume.toLowerCase())
    );

    return {
      planificareKey: key,
      extractedName,
      exactMatch: exactMatch ? exactMatch.nume : null,
      caseInsensitiveMatch: caseInsensitiveMatch ? caseInsensitiveMatch.nume : null,
      containsMatch: containsMatch ? containsMatch.nume : null
    };
  });

  // 5. Info despre tags_persoane
  const tagsPersoaneInfo = tagsPersoane.map((tagName: string) => {
    const tagObj = findTag(allTags, tagName);
    return {
      tagName,
      exists: !!tagObj,
      hasLinkedOperators: linkedTags(tagObj).length > 0,
      linkedOperatorsCount: linkedTags(tagObj).length
    };
  });

  return {
    ok: true,
    planificare_resurse: planificare,
    machineKeys,
    machineNames,
    tags_persoane: tagsPersoane,
    allGlobalTagsNames: allTags.map((t) => t.nume),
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
  };
});
