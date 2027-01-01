"use client";
import { filtruCautare } from '@/lib/cautare';
import { reportCalendarProductionStatus } from '@/lib/calendarOrderStatus';
import { useAppFeature } from '@/context/AppFeaturesProvider';
import { workflowRequest, signalWorkflow } from '@/lib/workflowClient';
import type { WorkflowView } from '@/lib/workflows';
import { createRefreshWork } from '@/lib/refreshWork';

import { useCallback, useMemo, useEffect, useRef, useState } from "react";
import pb from "@/lib/pocketbase";
import { configuredServerRoot, DEFAULT_PRINT_RECENT_DAYS, printBrowseRecentDays } from "@/lib/serverPaths";
import { machineExecutionRank, machinePlanKeys, machineTasksForDay, moveMachinePlan, reorderMachineBar, type MachineCalendarTask, type MachineOrder, type MachineTag } from "@/lib/machineCalendar";
import { MACHINE_TASK_FILTER, MACHINE_TASK_PREFIX, standaloneMetadata, standalonePlanPayload, standaloneRecordId, standaloneTaskPayload, standaloneTasksAsOrders, type StandaloneTaskInput, type StandaloneTaskRecord } from "@/lib/machineStandaloneTasks";
import { machineClonePlan, type MachineCloneDraft } from "@/lib/machineClone";
import { editCalendarOperation, type CalendarOperationAction } from '@/lib/calendarOperationActions';

export function useMachineCalendar(enabled: boolean, userId?: string, canEdit = false) {
  const workflowsEnabled = useAppFeature('operationDependencies');
  const [machines, setMachines] = useState<MachineTag[]>([]);
  const [orders, setOrders] = useState<MachineOrder[]>([]);
  const [savedIds, setSelectedIds] = useState<string[] | null>(null);
  // Până la prima alegere proprie se văd toate departamentele firmei.
  const selectedIds = useMemo(() => savedIds ?? machines.map(machine => machine.id), [savedIds, machines]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [browseRecentDays, setBrowseRecentDays] = useState(DEFAULT_PRINT_RECENT_DAYS);
  useEffect(() => {
    if (!enabled) return;
    let canceled = false;
    (async () => { try {
      const settings = await pb.collection("app_settings").getFirstListItem("", {fields: "comenzi_defaults", requestKey: null});
      if (!canceled) setBrowseRecentDays(printBrowseRecentDays(settings));
    } catch { /* use the default window when settings are unavailable */ } })();
    return () => { canceled = true; };
  }, [enabled]);
  const saving = useRef(false);
  const loadVersion = useRef(0);
  const loadWork = useRef<ReturnType<typeof createRefreshWork> | null>(null);
  const storageKey = `calendar_machines_${userId || "default"}`;

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
      setSelectedIds(Array.isArray(saved) ? saved.filter((id) => typeof id === "string") : null);
    } catch { setSelectedIds(null); }
  }, [storageKey]);

  const selectMachines = (ids: string[]) => {
    setSelectedIds(ids);
    try { localStorage.setItem(storageKey, JSON.stringify(ids)); } catch { /* browser storage optional */ }
  };
  const reorderMachines = (source: string, target: string) => selectMachines(reorderMachineBar(selectedIds, source, target));

  const read = useCallback(async (isCurrent: () => boolean) => {
    if (!enabled || !userId) return;
    const version = ++loadVersion.current;
    try {
      const [tags, records, standalone] = await Promise.all([
        pb.collection("global_tags").getFullList({ filter: 'tip="utilaj" && activ=true', sort: "nume", expand: "linked_operators.user_associated", requestKey: null }).then(tags => {
          if (isCurrent() && version === loadVersion.current && pb.authStore.record?.id === userId) {
            const next = (tags as unknown as MachineTag[]).map(machine => ({ ...machine, nume: machine.nume.trim() })).filter(machine => machine.nume);
            setMachines(previous => JSON.stringify(previous) === JSON.stringify(next) ? previous : next);
          }
          return tags;
        }),
        pb.collection("comenzi").getFullList({ filter: 'in_productie=true', fields: "id,titlu,client,ibee_id,data_start,termen_limita,in_productie,status,tags_utilaje,planificare_resurse,manual_path,path_nas_print", requestKey: null }),
        pb.collection("calendar_entries").getFullList({ filter: MACHINE_TASK_FILTER, fields: "id,group_id,text,notes,day,slot,done", requestKey: null }),
      ]);
      if (!isCurrent() || version !== loadVersion.current || pb.authStore.record?.id !== userId) return;
      const nextMachines = (tags as unknown as MachineTag[]).map((machine) => ({ ...machine, nume: machine.nume.trim() })).filter((machine) => machine.nume);
      const nextOrders = [...(records as unknown as MachineOrder[]), ...standaloneTasksAsOrders(standalone as unknown as StandaloneTaskRecord[], tags as unknown as MachineTag[])];
      setMachines(previous => JSON.stringify(previous) === JSON.stringify(nextMachines) ? previous : nextMachines);
      setOrders(previous => JSON.stringify(previous) === JSON.stringify(nextOrders) ? previous : nextOrders);
      setError("");
    } catch (err) { if (isCurrent() && version === loadVersion.current) setError(err instanceof Error ? err.message : "Nu s-a putut încărca planificarea departamentelor."); }
  }, [enabled, userId]);
  const load = useCallback(() => loadWork.current?.refresh() || Promise.resolve(), []);

  useEffect(() => {
    if (!enabled || !userId) return;
    const work = createRefreshWork(read); loadWork.current = work; void work.refresh();
    let disposed = false;
    let refreshTimer: ReturnType<typeof setTimeout>;
    const unsubscribers: (() => void)[] = [];
    for (const collection of ["comenzi", "global_tags", "calendar_entries"]) {
      pb.collection(collection).subscribe("*", event => {
        if (collection === 'calendar_entries' && Object.hasOwn(event.record, 'group_id') && !String(event.record.group_id || '').startsWith('machine-task:')) return;
        clearTimeout(refreshTimer); refreshTimer = setTimeout(() => { if (!disposed) void work.refresh(); }, 160);
      })
        .then((unsubscribe) => { if (disposed) unsubscribe(); else unsubscribers.push(unsubscribe); })
        .catch(() => { setError("Actualizarea în timp real nu este disponibilă. Folosește Reîncarcă departamentele."); });
    }
    return () => { disposed = true; clearTimeout(refreshTimer); work.stop(); if (loadWork.current === work) loadWork.current = null; unsubscribers.forEach((unsubscribe) => unsubscribe()); };
  }, [enabled, userId, read]);

  const schedule = async (orderId: string, machineId: string, day: string, key?: string, slot?: number) => {
    if (saving.current) throw new Error("O altă planificare se salvează. Încearcă din nou.");
    const machine = machines.find((item) => item.id === machineId);
    if (!machine) throw new Error("Departamentul nu mai este disponibil.");
    saving.current = true;
    setBusy(true);
    try {
      const originalOrderId = orderId;
      if (workflowsEnabled && !key && !standaloneRecordId(orderId)) {
        const [workflow] = await workflowRequest<WorkflowView[]>({ action: 'read', targets: [orderId] });
        if (!workflow) throw new Error('Workflow-ul nu a putut fi verificat. Reîncearcă planificarea.');
        if (workflow.saved) {
          const matches = workflow.nodes.filter(node => node.kind !== 'dummy' && node.machineId === machineId);
          if (matches.length > 1) throw new Error(`Workflow-ul are mai multe etape pentru ${machine.nume}. Alege etapa din Workflow pentru programare sau mută operația din calendarul departamentului.`);
          const node = matches[0];
          if (node?.missing) throw new Error('Operația din workflow nu mai este disponibilă. Verifică etapa înainte de programare.');
          if (node && !node.binding) {
            const nextSlot = slot ?? Math.max(-1, ...machineTasksForDay(orders, machine, day, machines.map(item => item.nume)).map(task => machineExecutionRank(task.plan, day))) + 1;
            await workflowRequest({ action: 'plan', target: workflow.root, nodeId: node.id, revision: workflow.revision, start: day, end: day, slot: nextSlot, calendarPlacement: true });
            await reportCalendarProductionStatus(orderId); signalWorkflow([orderId]); await load(); return;
          }
          if (node?.binding?.type === 'task') orderId = 'machine-task:' + node.binding.taskId;
          else if (node?.binding?.type === 'order') { orderId = node.binding.orderId; key = node.binding.key; }
        }
      }
      const standaloneId = standaloneRecordId(orderId);
      if (standaloneId) {
        const record = await pb.collection("calendar_entries").getOne(standaloneId) as unknown as StandaloneTaskRecord;
        const nextSlot = slot ?? Math.max(-1, ...machineTasksForDay(orders, machine, day, machines.map((item) => item.nume)).map((task) => machineExecutionRank(task.plan, day))) + 1;
        const plan = moveMachinePlan(standaloneMetadata(record).plan, day, nextSlot);
        await pb.collection("calendar_entries").update(standaloneId, {
          ...standalonePlanPayload(record, plan), group_id: `${MACHINE_TASK_PREFIX}${machine.id}`,
        });
        await reportCalendarProductionStatus(standaloneId && originalOrderId.startsWith('machine-task:') ? standaloneMetadata(record).workflowOrderId : originalOrderId);
        signalWorkflow([originalOrderId, orderId]); await load();
        return;
      }
      // Citire proaspătă: păstrează progresul și stările schimbate de operator.
      const record = await pb.collection("comenzi").getOne(orderId);
      const plan = { ...(record.planificare_resurse || {}) };
      const names = machines.map((item) => item.nume.trim());
      const keys = machinePlanKeys(plan, machine.nume.trim(), names);
      if (key && !keys.includes(key)) throw new Error("Operația nu mai este disponibilă pe acest departament. Reîncarcă planificarea.");
      if (!key && keys.length > 1) throw new Error("Comanda are mai multe operații pe acest departament. Mută cartonașul operației din calendarul dedicat.");
      const targetKey = key || keys[0] || machine.nume.trim();
      const nextSlot = slot ?? (Math.max(-1, ...machineTasksForDay(orders, machine, day, names).map((task) => task.plan.calendar_slot ?? 0)) + 1);
      plan[targetKey] = moveMachinePlan(plan[targetKey] || { status: "idle", progress: 0 }, day, nextSlot, record.data_start?.slice(0, 10));
      const tags = Array.isArray(record.tags_utilaje) ? record.tags_utilaje : [];
      const updated = await pb.collection("comenzi").update(orderId, {
        planificare_resurse: plan,
        in_productie: true,
        tags_utilaje: [...new Set([...tags, machine.nume.trim()])],
      });
      await reportCalendarProductionStatus(orderId);
      loadVersion.current += 1;
      setOrders((current) => [...current.filter((order) => order.id !== orderId), updated as unknown as MachineOrder]);
      setError("");
    } finally { saving.current = false; setBusy(false); }
  };

  const saveClone = async (draft: MachineCloneDraft) => {
    if (saving.current) throw new Error("O altă modificare se salvează. Încearcă din nou.");
    const machine = machines.find((item) => item.id === draft.machine.id);
    if (!machine) throw new Error("Departamentul destinație nu mai este disponibil.");
    saving.current = true; setBusy(true);
    try {
      const position = Math.max(-1, ...machineTasksForDay(orders, machine, draft.start, machines.map((item) => item.nume)).map((task) => machineExecutionRank(task.plan, draft.start))) + 1;
      const clonedPlan = machineClonePlan(draft, position);
      const sourceId = standaloneRecordId(draft.source.order.id);
      if (sourceId) {
        const original = await pb.collection("calendar_entries").getOne(sourceId) as unknown as StandaloneTaskRecord;
        standaloneMetadata(original);
        if (original.group_id !== `${MACHINE_TASK_PREFIX}${draft.source.machine.id}`) throw new Error("Taskul sursă a fost mutat pe alt departament. Reîncepe clonarea.");
        const payload = standaloneTaskPayload({ machineId: machine.id, title: draft.title, details: draft.details, serverPath: draft.serverPath, printServerPath: draft.printServerPath, start: draft.start, end: draft.end });
        const metadata = JSON.parse(payload.notes);
        metadata.plan = clonedPlan;
        await pb.collection("calendar_entries").create({ ...payload, notes: JSON.stringify(metadata), slot: position, ...(userId ? { created_by: userId } : {}) });
      } else {
        const record = await pb.collection("comenzi").getOne(draft.source.order.id);
        const plans = { ...record.planificare_resurse };
        if (!plans[draft.source.key]) throw new Error("Operația sursă nu mai există. Reîncepe clonarea.");
        let key = machine.nume;
        for (let index = 1; Object.hasOwn(plans, key); index++) key = `${machine.nume}__clone_${index}`;
        plans[key] = clonedPlan;
        const tags = Array.isArray(record.tags_utilaje) ? record.tags_utilaje : [];
        await pb.collection("comenzi").update(record.id, { planificare_resurse: plans, in_productie: true, tags_utilaje: [...new Set([...tags, machine.nume])] });
      }
      if (!sourceId) await reportCalendarProductionStatus(draft.source.order.id);
      await load();
    } finally { saving.current = false; setBusy(false); }
  };

  const changeDates = async (orderId: string, key: string, start: string, end: string) => {
    if (!start || !end || end < start) throw new Error("Intervalul operației este invalid.");
    if (saving.current) throw new Error("O altă planificare se salvează. Încearcă din nou.");
    saving.current = true;
    setBusy(true);
    try {
      const standaloneId = standaloneRecordId(orderId);
      if (standaloneId) {
        const record = await pb.collection("calendar_entries").getOne(standaloneId) as unknown as StandaloneTaskRecord;
        await pb.collection("calendar_entries").update(standaloneId, standalonePlanPayload(record, {
          start: new Date(`${start}T12:00:00`).toISOString(), end: new Date(`${end}T12:00:00`).toISOString(),
        }));
        await load(); return;
      }
      const record = await pb.collection("comenzi").getOne(orderId);
      const plan = { ...(record.planificare_resurse || {}) };
      if (!plan[key]) throw new Error("Operația nu mai există.");
      plan[key] = { ...plan[key], start: new Date(`${start}T12:00:00`).toISOString(), end: new Date(`${end}T12:00:00`).toISOString() };
      await pb.collection("comenzi").update(orderId, { planificare_resurse: plan });
      await load();
    } finally { saving.current = false; setBusy(false); }
  };

  const searchOrders = useCallback(async (query: string): Promise<MachineOrder[]> => {
    if (!query.trim()) return [];
    const result = await pb.collection("comenzi").getList(1, 30, {
      filter: `status != "anulata" && status != "cerere" && ${filtruCautare(pb, query, ['titlu', 'client', 'ibee_id', 'numar'], '?~')}`,
      fields: "id,titlu,client,ibee_id,status", sort: "-updated", requestKey: null,
    });
    return result.items as unknown as MachineOrder[];
  }, []);

  const removeTask = async (orderId: string, key: string) => {
    if (saving.current) throw new Error("O altă planificare se salvează. Încearcă din nou.");
    saving.current = true; setBusy(true);
    try {
      const standaloneId = standaloneRecordId(orderId);
      if (standaloneId) {
        const record = await pb.collection("calendar_entries").getOne(standaloneId) as unknown as StandaloneTaskRecord;
        standaloneMetadata(record);
        await pb.collection("calendar_entries").delete(standaloneId);
        await load(); return;
      }
      const record = await pb.collection("comenzi").getOne(orderId);
      const plan = { ...(record.planificare_resurse || {}) };
      delete plan[key];
      await pb.collection("comenzi").update(orderId, { planificare_resurse: plan });
      await load();
    } finally { saving.current = false; setBusy(false); }
  };

  const saveStandalone = async (input: StandaloneTaskInput, id?: string) => {
    if (saving.current) throw new Error("O altă planificare se salvează. Încearcă din nou.");
    if (!machines.some((machine) => machine.id === input.machineId)) throw new Error("Departamentul nu mai este disponibil.");
    saving.current = true; setBusy(true);
    try {
      const collection = pb.collection("calendar_entries");
      if (id) {
        const previous = await collection.getOne(id) as unknown as StandaloneTaskRecord;
        if (standaloneMetadata(previous).linkTargetId) throw new Error("Taskul are o legare începută. Folosește «Leagă de o comandă» pentru a o finaliza.");
        await collection.update(id, standaloneTaskPayload(input, previous));
      } else {
        const machine = machines.find((item) => item.id === input.machineId)!;
        const nextSlot = Math.max(-1, ...machineTasksForDay(orders, machine, input.start, machines.map((item) => item.nume)).map((task) => machineExecutionRank(task.plan, input.start))) + 1;
        const payload = standaloneTaskPayload(input);
        const metadata = JSON.parse(payload.notes);
        metadata.plan.calendar_slot = nextSlot;
        await collection.create({ ...payload, notes: JSON.stringify(metadata), slot: nextSlot, ...(userId ? { created_by: userId } : {}) });
      }
      await load();
    } finally { saving.current = false; setBusy(false); }
  };

  const reorderTask = async (task: MachineCalendarTask, day: string, direction: -1 | 1) => {
    if (saving.current) throw new Error("O altă modificare se salvează. Încearcă din nou.");
    const tasks = machineTasksForDay(orders, task.machine, day, machines.map((machine) => machine.nume));
    const index = tasks.findIndex((item) => item.order.id === task.order.id && item.key === task.key);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= tasks.length) return;
    if (tasks[index].plan.status === 'finished' || tasks[target].plan.status === 'finished') return;
    [tasks[index], tasks[target]] = [tasks[target], tasks[index]];
    saving.current = true; setBusy(true);
    try {
      for (const [position, item] of tasks.entries()) {
        const standaloneId = standaloneRecordId(item.order.id);
        if (standaloneId) {
          const record = await pb.collection("calendar_entries").getOne(standaloneId) as unknown as StandaloneTaskRecord;
          const plan = standaloneMetadata(record).plan;
          await pb.collection("calendar_entries").update(standaloneId, standalonePlanPayload(record, {day_order: {...plan.day_order, [day]: position}}));
        } else {
          const record = await pb.collection("comenzi").getOne(item.order.id);
          const plans = {...record.planificare_resurse};
          if (!plans[item.key]) throw new Error("O operație a fost schimbată. Reîncarcă planificarea.");
          plans[item.key] = {...plans[item.key], day_order: {...plans[item.key].day_order, [day]: position}};
          await pb.collection("comenzi").update(item.order.id, {planificare_resurse: plans});
        }
      }
    } finally { await load(); saving.current = false; setBusy(false); }
  };

  const saveTaskDetails = async (task: MachineCalendarTask, details: string, paths?: { serverPath: string; printServerPath: string }) => {
    if (saving.current) throw new Error("O altă modificare se salvează. Încearcă din nou.");
    if (details.length > 10000) throw new Error("Detaliile pot avea cel mult 10.000 de caractere.");
    saving.current = true; setBusy(true);
    try {
      const standaloneId = standaloneRecordId(task.order.id);
      if (standaloneId) {
        const record = await pb.collection("calendar_entries").getOne(standaloneId) as unknown as StandaloneTaskRecord;
        if (record.group_id !== `${MACHINE_TASK_PREFIX}${task.machine.id}`) throw new Error("Taskul a fost mutat pe alt departament. Reîncarcă lista.");
        await pb.collection("calendar_entries").update(standaloneId, standalonePlanPayload(record, { operator_details: details.trim() }));
      } else {
        const record = await pb.collection("comenzi").getOne(task.order.id);
        const plans = { ...record.planificare_resurse };
        if (!plans[task.key]) throw new Error("Operația nu mai există. Reîncarcă lista.");
        plans[task.key] = { ...plans[task.key], operator_details: details.trim() };
        await pb.collection("comenzi").update(task.order.id, { planificare_resurse: plans,
          ...(paths ? { manual_path: paths.serverPath.trim(), path_nas_print: paths.printServerPath.trim() } : {}) });
      }
      await load();
    } finally { saving.current = false; setBusy(false); }
  };

  const linkStandalone = async (id: string, orderId: string, input: StandaloneTaskInput) => {
    if (saving.current) throw new Error("O altă modificare se salvează. Încearcă din nou.");
    const machine = machines.find((item) => item.id === input.machineId);
    if (!machine) throw new Error("Departamentul nu mai este disponibil.");
    saving.current = true; setBusy(true);
    try {
      const workflowLink = workflowsEnabled ? await workflowRequest<{handled:boolean}>({action:'link',target:'machine-task:'+id,orderId}) : {handled:false};
      if(workflowLink.handled){signalWorkflow();await load();return;}
      const source = await pb.collection("calendar_entries").getOne(id) as unknown as StandaloneTaskRecord;
      const original = standaloneMetadata(source);
      if (source.group_id !== `${MACHINE_TASK_PREFIX}${machine.id}`) throw new Error("Taskul a fost mutat pe alt departament. Reîncarcă lista.");
      if (original.linkTargetId && original.linkTargetId !== orderId) throw new Error("Legarea a început deja către altă comandă. Selectează aceeași comandă pentru a finaliza.");
      const record = await pb.collection("comenzi").getOne(orderId);
      if (!record || record.status === "livrat" || record.status === "anulata") throw new Error("Selectează o comandă activă, nelivrată.");
      const payload = standaloneTaskPayload(input, source);
      const metadata = standaloneMetadata({ ...source, ...payload });
      const plans = { ...record.planificare_resurse };
      const key = `${machine.nume}__task_${id}`;
      if (plans[key] && plans[key].source_task_id !== id) throw new Error("Există deja o operație cu acest identificator.");
      // Durable intent prevents a failed cleanup from being retried on another order.
      if (!original.linkTargetId) await pb.collection("calendar_entries").update(id, {
        ...payload, notes: JSON.stringify({ ...metadata, linkTargetId: orderId }),
      });
      if (!plans[key]) {
        plans[key] = { ...metadata.plan, source_task_id: id,
          source_task: { machineId: machine.id, title: payload.text, details: metadata.details, serverPath: metadata.serverPath, printServerPath: metadata.printServerPath },
        };
        await pb.collection("comenzi").update(orderId, { planificare_resurse: plans, in_productie: true,
          tags_utilaje: [...new Set([...(Array.isArray(record.tags_utilaje) ? record.tags_utilaje : []), machine.nume])],
          ...(metadata.serverPath ? { manual_path: metadata.serverPath } : {}),
          ...(metadata.printServerPath ? { path_nas_print: metadata.printServerPath } : {}),
        });
      }
      // Only remove the free task after the order contains its complete operation.
      // Retrying cleanup never overwrites progress changed by the operator.
      await pb.collection("calendar_entries").delete(id);
      await load();
    } catch (err) {
      await load();
      throw new Error(`${err instanceof Error ? err.message : "Legarea a eșuat."} Dacă legarea a început, reîncearcă pe aceeași comandă pentru a o finaliza.`);
    } finally { saving.current = false; setBusy(false); }
  };

  const getServerRoot = useCallback(async (purpose: "production" | "print" = "production") => {
    const settings = await pb.collection("app_settings").getFirstListItem("", { fields: "nas_path,comenzi_defaults", requestKey: null });
    return configuredServerRoot(settings, purpose);
  }, []);

  const editOperation = async (task: MachineCalendarTask, action: CalendarOperationAction) => {
    if (!enabled || !canEdit || !userId) throw new Error('Nu ai drept de modificare în calendar.');
    if (saving.current) throw new Error('O altă modificare se salvează. Încearcă din nou.');
    saving.current = true; setBusy(true);
    try {
      const actor = pb.authStore.record;
      if (!actor || actor.id !== userId) throw new Error('Sesiunea a expirat.');
      return await editCalendarOperation(task, action, { ...actor, id: actor.id }, canEdit);
    } finally {
      await load(); saving.current = false; setBusy(false);
    }
  };

  return { machines, orders, selectedIds, selectMachines, reorderMachines, error, busy, load, schedule, saveClone, changeDates, searchOrders, removeTask, saveStandalone, saveTaskDetails, linkStandalone, getServerRoot, reorderTask, browseRecentDays, editOperation };
}
