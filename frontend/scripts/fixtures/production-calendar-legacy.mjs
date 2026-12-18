// Frozen pre-optimization method, used only as a regression oracle.
export const legacyCalendarStatus = String.raw`
  async calendarStatus(actor: Actor, body: Data): Promise<CalendarProductionStatus[]> {
    const requested = [...new Set(ids(body.orderIds))];
    if (requested.length > 50 || requested.some(id => !productionTargetValid(id))) throw new WorkflowIssueError('Selectează maximum 50 de comenzi valide.');
    if (!requested.length) return [];
    let assignedOnly=false;
    try { await this.editor(actor, true); } catch(error) { if (!(error instanceof WorkflowIssueError) || error.status !== 403) throw error; assignedOnly=true; }
    const client = this.client(actor), filter = (field: string, values: string[]) => values.map(id => this.admin.filter(field+'={:id}', { id })).join(' || ');
    let orders = await loadProductionTargets(client, requested);
    if (assignedOnly) {
      const [user,tags]=await Promise.all([this.user(actor),this.admin.collection('global_tags').getFullList({expand:'linked_operators'})]);
      orders=orders.filter(order=>operatorOwnsProductionOrder(order,actor.id,user.assigned_machines,tags));
      if(!orders.length)throw new WorkflowIssueError('Nu ai acces la lucrările solicitate.',403);
    }
    if (!orders.length) return [];
    const orderIds = orders.map(order => String(order.id)), plainIds = orderIds.filter(id => !productionTaskId(id)), scope = filter('issue_key', orderIds);
    const [articles, versions, confirmations, revisions, waiting, entries] = await Promise.all([
      plainIds.length ? client.collection('estimari_articole').getFullList({ filter: filter('comanda_id', plainIds), requestKey: null }) : [],
      plainIds.length ? client.collection('estimari').getFullList({ filter: '('+filter('articol_id.comanda_id', plainIds)+') && selectata=true', requestKey: null }) : [],
      this.admin.collection(STORE).getFullList({ filter: '('+scope+') && fingerprint="production-readiness:state"' }),
      this.admin.collection(STORE).getFullList({ filter: '('+scope+') && fingerprint="production-revision:event"' }),
      this.admin.collection(STORE).getFullList({ filter: '('+scope+') && fingerprint~"production-revision:waiting:"' }),
      plainIds.length ? this.admin.collection('calendar_entries').getFullList({ filter: '('+filter('comanda', plainIds)+') && done!=true && day>="1900-01-01" && day<="9999-12-31"', fields: 'comanda,day,done' }) : [],
    ]);
    return orders.map((order): CalendarProductionStatus => {
      const active = !terminalProductionOrder(order) && (activeMachinePlan(order.planificare_resurse) || entries.some(entry => entry.comanda === order.id && activeCalendarEntry(entry)));
      try {
        const owned = articles.filter(article => article.comanda_id === order.id), articleIds = new Set(owned.map(article => article.id));
        const current = Object.fromEntries(confirmations.filter(row => row.issue_key === order.id).map(row => { const event = object(row.cursor) as unknown as ConfirmationEvent; return [event.section,event]; }));
        const orderRevisions=revisions.filter(row=>row.issue_key===order.id).map(row=>object(row.cursor) as unknown as RevisionHead);
        const pendingForUser=new Set(waiting.filter(row=>row.issue_key===order.id&&object(row.cursor).actorId===actor.id).map(row=>String(object(row.cursor).eventId)));
        const pendingRevisionId=orderRevisions.filter(row=>pendingForUser.has(row.id)).sort((a,b)=>a.at.localeCompare(b.at))[0]?.id;
        return {...calendarProductionStatus({ orderId: String(order.id), active, signatures: productionSignatures(order, owned, versions.filter(version => articleIds.has(version.articol_id))), confirmations: current, pendingReceipts: waiting.filter(row => row.issue_key === order.id).length, revisions: orderRevisions }),pendingRevisionId};
      } catch { return { orderId: String(order.id), active, state: 'unknown', pendingReceipts: 0, outdated: [] }; }
    });
  }
`;
