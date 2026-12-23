import { diagnosticRoute, findTag, linkedTags, plannedMachine, type DiagnosticOrder, type DiagnosticTag, type DiagnosticUser } from '@/lib/server/diagnosticRoute';

export const POST = diagnosticRoute('operator-link', async (pb, { comandaId, operatorEmail }) => {
  const { items } = await pb.collection('users').getList<DiagnosticUser>(1, 1, {
    filter: pb.filter('email={:email}', { email: operatorEmail }),
    fields: 'id,email,name,nume_complet,assigned_machines',
  });
  const operator = items[0];
  if (!operator) return { ok: false, error: 'Operatorul nu a fost găsit.' };

  const order = await pb.collection('comenzi').getOne<DiagnosticOrder>(comandaId);
  const tags = await pb.collection('global_tags').getFullList<DiagnosticTag>({
    fields: 'id,nume,tip,user_associated,linked_operators',
  });
  const machineKeys = Object.keys(order.planificare_resurse || {});
  const machineNames = machineKeys.map(key => plannedMachine(key, tags));
  const people = order.tags_persoane || [];

  function describe(tag: DiagnosticTag | undefined, machine: boolean) {
    if (!tag) return { tagExists: false, linkedOperators: [], operatorLinked: false };
    const accounts = new Map<string, string>();
    const refs = machine ? linkedTags(tag) : [tag.id];
    for (const ref of refs) {
      const person = tags.find(item => item.id === ref);
      if (person?.user_associated) accounts.set(person.user_associated, person.nume);
    }
    const assigned = machine && !!operator.assigned_machines?.includes(tag.id);
    return {
      tagExists: true, tagId: tag.id,
      linkedOperatorIds: [...accounts.keys()],
      linkedOperatorNames: [...accounts.values()],
      operatorLinked: assigned || accounts.has(operator.id),
    };
  }

  const machineTagsInfo = machineNames.map(utilaj => ({
    utilaj, ...describe(tags.find(tag => tag.nume === utilaj && (!tag.tip || tag.tip === 'utilaj')), true),
  }));
  const tagsPersoaneInfo = people.map(tag => ({ tag, ...describe(findTag(tags, tag), false) }));

  return {
    ok: true,
    operator: { id: operator.id, email: operator.email, nume: operator.nume_complet || operator.name || operator.email },
    comanda: { id: comandaId, titlu: order.titlu, machineKeys, machineNames, tags_persoane: people },
    machineTagsInfo,
    tagsPersoaneInfo,
    summary: {
      totalUtilaje: machineNames.length,
      utilizeLegateCorect: machineTagsInfo.filter(m => m.operatorLinked).length,
      totalTagsPersoane: people.length,
      tagsPersoaneLegateCorrct: tagsPersoaneInfo.filter(t => t.operatorLinked).length,
      operatorArPrimeaNotificari: machineTagsInfo.some(m => m.operatorLinked) || tagsPersoaneInfo.some(t => t.operatorLinked),
    },
  };
});
