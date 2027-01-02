"use client";
import { anunta } from '@/components/ui/Anulare';
import { reportCalendarProductionStatus } from '@/lib/calendarOrderStatus';
import NextImage from 'next/image';
import { useCallback, useEffect, useRef, useState, type ClipboardEvent as ReactClipboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { Plus, Save, Trash2, X, LayoutTemplate, GitBranch, WandSparkles, ZoomIn, ZoomOut, Grid3X3, FileDown, Copy, Lock } from 'lucide-react';
import { workflowRequest, signalWorkflow } from '@/lib/workflowClient';
import { workflowCycle, workflowNodeOptions, workflowShowsOnCalendar, workflowRequiresScheduling, workflowDummyColor, workflowDummyLabel, type WorkflowNode, type WorkflowTemplate, type WorkflowView, type WorkflowRegion } from '@/lib/workflows';
import { watchWorkflow } from '@/context/WorkflowProvider';
import { createCalendarRefresh } from '@/lib/calendarRefresh';
import { dependencyStatusText } from '@/lib/operationDependencies';
import useUnsavedChanges from '@/hooks/useUnsavedChanges';
import useWorkflowViewport from '@/hooks/useWorkflowViewport';
import { prepareWorkflowImage, uploadWorkflowImage } from '@/lib/workflowImages';
import { workflowCoordinate } from '@/lib/workflowCanvas';
import { appendWorkspaceTemplate, arrangeWorkspace, freeWorkspacePosition, expandWorkspaceSelection, selectedWorkspaceTemplate, workspaceBounds, workspaceContains, workspaceDelta, workspaceIntersects, workspaceNodeRect, type WorkspaceRect } from '@/lib/workflowWorkspace';
const NODE_WIDTH = 220, NODE_HEIGHT = 126, MIME = 'application/x-visual-workflow-machine';
const randomId = () => crypto.randomUUID().replaceAll('-', '').slice(0, 15);
const cleanNodes = (nodes: WorkflowNode[]) => nodes.map(({ id, machineId, label, instructions, x, y, incoming, binding, kind, showOnCalendar, requiresScheduling, dummyState, groupId, locked }) => ({ id, machineId, label, instructions, x, y, incoming, ...workflowNodeOptions({ kind, showOnCalendar, requiresScheduling, dummyState, groupId, locked }), ...(binding ? { binding } : {}) }));
export default function WorkflowEditor({ target, showTemplates = false, onClose }: { target: string; showTemplates?: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null), canvas = useRef<HTMLDivElement>(null), busyRef = useRef(false);
  const [view, setView] = useState<WorkflowView | null>(null), [nodes, setNodes] = useState<WorkflowNode[]>([]), [base, setBase] = useState('');
  const [selected, setSelectedValue] = useState(''), [edge, setEdge] = useState<{ from: string; to: string } | null>(null), [connect, setConnect] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState(''), [stale, setStale] = useState(false), [attempt, setAttempt] = useState(0);
  const { viewport, zoom, panning, changeZoom, startPan } = useWorkflowViewport();
  const [snap, setSnap] = useState(false), [pdfBusy, setPdfBusy] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(showTemplates), [templates, setTemplates] = useState<WorkflowTemplate[]>([]), [templateName, setTemplateName] = useState(''), [templateError, setTemplateError] = useState('');
  const [regions, setRegions] = useState<WorkflowRegion[]>([]), [selection, setSelectionValue] = useState<string[]>([]), [area, setArea] = useState<WorkspaceRect | null>(null), [marquee, setMarquee] = useState<WorkspaceRect | null>(null);
  const [imageData, setImageData] = useState<Record<string, string>>({}), [imageErrors, setImageErrors] = useState<Record<string, string>>({}), [imageAttempt, setImageAttempt] = useState(0);
  const imageScope = [...new Set(regions.map(region => region.imageId).filter(Boolean))].sort().join('|');
  useEffect(() => {
    if (!view?.root || !imageScope) return;
    const missing = imageScope.split('|').filter(id => !imageData[id] && !imageErrors[id]); if (!missing.length) return;
    let alive = true; const controller = new AbortController();
    void Promise.all(missing.map(async imageId => { try { const templateId = templates.find(template => template.regions?.some(region => region.imageId === imageId))?.id; const value = await workflowRequest<{ data: string }>({ action: 'readImage', target: view.root, imageId, templateId }, controller.signal); return { imageId, data: value.data }; } catch (error) { return { imageId, error: error instanceof Error ? error.message : 'Imagine indisponibilă.' }; } })).then(results => { if (!alive) return; setImageData(old => ({ ...old, ...Object.fromEntries(results.filter(item => item.data).map(item => [item.imageId, item.data!])) })); setImageErrors(old => ({ ...old, ...Object.fromEntries(results.map(item => [item.imageId, item.error || ''])) })); });
    return () => { alive = false; controller.abort(); };
  }, [imageScope, view?.root, templates, imageAttempt, imageData, imageErrors]);
  const marqueeDrag = useRef<{ x: number; y: number; base: string[]; moved: boolean; zone: boolean } | null>(null);
  const resizeRegion = useRef<{ id: string; x: number; y: number; width: number; height: number } | null>(null);
  const skipCanvasClick = useRef(0), zoneTitleInput = useRef<HTMLInputElement>(null), focusZoneTitle = useRef('');
  useEffect(() => { if (focusZoneTitle.current !== selected || templateOpen) return; const input = zoneTitleInput.current; if (input) { input.focus({ preventScroll: true }); input.select(); focusZoneTitle.current = ''; } }, [selected, templateOpen]);
  const [start, setStart] = useState(() => new Date().toLocaleDateString('sv-SE')), [end, setEnd] = useState(() => new Date().toLocaleDateString('sv-SE'));
  const movement = useRef<{ id: string; sourceId: string; clone: boolean; cloned: boolean; clientX: number; clientY: number; x: number; y: number; moved: boolean; origins: (WorkspaceRect & { id: string })[] } | null>(null);
  const cloneClick = useRef<{ id: string; until: number } | null>(null);
  const dirty = JSON.stringify({ nodes: cleanNodes(nodes), regions }) !== base;
  const selectIds = (ids: string[], primary = ids[ids.length - 1] || '') => { const next = expandWorkspaceSelection(ids, nodes, regions); setSelectionValue(next); setSelectedValue(next.includes(primary) ? primary : next[next.length - 1] || ''); };
  const setSelected = (id: string) => { selectIds(id ? [id] : [], id); setArea(null); };
  useUnsavedChanges(() => busyRef.current || !!view && dirty);
  const adopt = useCallback((value: WorkflowView) => { setView(value); setNodes(cleanNodes(value.nodes)); setRegions(value.regions || []); setBase(JSON.stringify({ nodes: cleanNodes(value.nodes), regions: value.regions || [] })); setStale(false); }, []);
  useEffect(() => { const current = dialog.current; current?.showModal(); return () => current?.close(); }, []);
  useEffect(() => {
    const controller = new AbortController();
    workflowRequest<WorkflowView[]>({ action: 'read', targets: [target] }, controller.signal).then(([value]) => { if (!controller.signal.aborted) { if(!value)throw Error('Lucrarea nu mai este accesibilă.');adopt(value); setError(''); } }).catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [target, attempt, adopt]);
  const revision = view?.revision, signature = view?.signature, root = view?.root;
  useEffect(() => {
    if (revision === undefined || !root) return;
    const controller = new AbortController();
    const work = createCalendarRefresh({ targets: [root], isVisible: () => document.visibilityState === 'visible' && navigator.onLine, read: async (_, isCurrent) => {
      try { const [fresh] = await workflowRequest<WorkflowView[]>({ action: 'read', targets: [root] }, controller.signal);
        if (!isCurrent() || controller.signal.aborted || busyRef.current || !fresh) return;
        if (fresh.revision !== revision || fresh.signature !== signature) setStale(true); else setView(fresh);
      } catch { /* Draft is preserved; saving verifies the server revision again. */ }
    } });
    const stop = watchWorkflow(work.invalidate, () => [root], () => view ? { [root]: view } : {});
    return () => { work.stop(); controller.abort(); stop(); };
  }, [root, revision, signature, view]);
  const close = () => { if (!busyRef.current && (!view || !dirty || window.confirm('Închizi workflow-ul și renunți la modificările nesalvate?'))) onClose(); };
  const reload = () => { if (!busyRef.current && (!dirty || window.confirm('Reîncarci workflow-ul și renunți la modificările nesalvate?'))) { setView(null); setError(''); setAttempt(value => value + 1); } };
  const save = async () => {
    if (!view?.canEdit || busyRef.current || stale) return;
    if (workflowCycle(nodes)) { setError('Legăturile formează un circuit. Elimină legătura care întoarce fluxul înapoi.'); return; }
    busyRef.current = true; setBusy(true); setError(''); setNotice('');
    try { const fresh = await workflowRequest<WorkflowView>({ action: 'save', target: view.root, revision: view.revision, signature: view.signature, nodes: cleanNodes(nodes), regions }); adopt(fresh); signalWorkflow([target, fresh.root]); setNotice('Workflow salvat. Operațiile neprogramate rămân în afara programului departamentelor.'); }
    catch (error) { setError(error instanceof Error ? error.message : 'Salvarea a eșuat.'); }
    finally { busyRef.current = false; setBusy(false); }
  };
  const add = (machineId: string, x = 40 + nodes.length % 4 * 260, y = 40 + Math.floor(nodes.length / 4) * 160) => {
    if (!view?.canEdit || busy || nodes.length >= 40) return;
    const machine = view.machines.find(item => item.id === machineId); if (!machine) return;
    const id = randomId(); setNodes(old => [...old, { id, machineId, label: machine.name, instructions: '', x: workflowCoordinate(x, snap), y: workflowCoordinate(y, snap), incoming: [] }]); setSelected(id); setNotice('');
  };
  const link = (from: string, to: string) => {
    if (!view?.canEdit || busy || from === to || !nodes.some(node => node.id === from) || !nodes.some(node => node.id === to)) return;
    const next = nodes.map(node => node.id === to ? { ...node, incoming: [...new Set([...node.incoming, from])] } : node);
    if (workflowCycle(next)) { setError('Această legătură ar crea un circuit.'); return; }
    setNodes(next); setConnect(''); setError('');
  };
  const addDummy = (x = 40 + nodes.length % 4 * 260, y = 40 + Math.floor(nodes.length / 4) * 160) => {
    if (!view?.canEdit || busy || nodes.length >= 40) return;
    const id = randomId();
    setNodes(old => [...old, { id, kind: 'dummy', machineId: '', label: 'Reper vizual', instructions: '', x: workflowCoordinate(x, snap), y: workflowCoordinate(y, snap), incoming: [], showOnCalendar: false }]);
    setSelected(id); setEdge(null); setConnect(''); setTemplateOpen(false); setNotice('Cartonaș DUMMY adăugat. Bifează „Afișează în calendar” dacă vrei să apară pe comandă.');
  };
  const cloneNode = (node: WorkflowNode, x = node.x > 5460 ? node.x - 40 : node.x + 40, y = node.y > 5460 ? node.y - 40 : node.y + 40) => {
    if (!view?.canEdit || busy) return;
    if (nodes.length >= 40) { setError('Workflow-ul poate avea maximum 40 de operații.'); return; }
    const id = randomId();
    const copy: WorkflowNode = { id, machineId: node.machineId, label: node.label, instructions: node.instructions, x: workflowCoordinate(x, snap), y: workflowCoordinate(y, snap), incoming: [], ...workflowNodeOptions({ ...node, groupId: undefined, locked: false }), ...(node.kind === 'dummy' ? { dummyState: 'grey' as const } : {}) };
    setNodes(old => [...old, copy]); setSelected(id); setEdge(null); setConnect(''); setTemplateOpen(false); setError('');
    setNotice('Operație clonată în draft, fără programare sau legături. Poți edita copia, apoi salvează workflow-ul.');
    return id;
  };
  const remove = () => {
    if (!view?.canEdit || busy) return;
    if (edge) { setNodes(old => old.map(node => node.id === edge.to ? { ...node, incoming: node.incoming.filter(id => id !== edge.from) } : node)); setEdge(null); return; }
    const ids = selection.length ? selection : selected ? [selected] : [];
    if (!ids.length) return;
    if ([...nodes, ...regions].some(item => ids.includes(item.id) && item.locked)) { setError('Deblochează elementele selectate înainte de ștergere.'); return; }
    if (nodes.some(node => ids.includes(node.id) && node.binding && !view.nodes.find(item => item.id === node.id)?.missing)) { setError('Selecția conține operații programate. Scoate-le întâi din calendar; progresul este păstrat.'); return; }
    const scoase = nodes.filter(node => ids.includes(node.id)), zone = regions.filter(region => ids.includes(region.id)), legaturi = new Map(nodes.map(node => [node.id, node.incoming.filter(id => ids.includes(id))]));
    setNodes(old => old.filter(node => !ids.includes(node.id)).map(node => ({ ...node, incoming: node.incoming.filter(id => !ids.includes(id)) }))); setRegions(old => old.filter(region => !ids.includes(region.id))); setSelected('');
    anunta(ids.length === 1 ? 'Element șters' : `${ids.length} elemente șterse`, () => { setNodes(old => [...old.map(node => ({ ...node, incoming: [...new Set([...node.incoming, ...(legaturi.get(node.id) || [])])] })), ...scoase.filter(node => !old.some(x => x.id === node.id))]); setRegions(old => [...old, ...zone.filter(region => !old.some(x => x.id === region.id))]); });
  };
  const schedule = async () => {
    if (!view?.canEdit || busy || !selected) return;
    if (dirty || !view.saved) { setError('Salvează întâi workflow-ul, apoi programează operația selectată.'); return; }
    busyRef.current = true; setBusy(true); setError('');
    try { const fresh = await workflowRequest<WorkflowView>({ action: 'plan', target: view.root, nodeId: selected, revision: view.revision, start, end, calendarPlacement: true }); await reportCalendarProductionStatus(view.linkedOrderId); adopt(fresh); signalWorkflow([target, fresh.root]); setNotice('Operația apare acum în calendarul departamentului și în modul operator.'); }
    catch (error) { setError(error instanceof Error ? error.message : 'Programarea a eșuat.'); }
    finally { busyRef.current = false; setBusy(false); }
  };
  const loadTemplates = () => { void workflowRequest<WorkflowTemplate[]>({ action: 'templates' }).then(setTemplates).catch(error => setTemplateError(error.message)); };
  useEffect(() => { if (templateOpen && view?.canEdit) { let alive = true; const controller = new AbortController(); workflowRequest<WorkflowTemplate[]>({ action: 'templates' }, controller.signal).then(values => { if (alive) setTemplates(values); }).catch(error => { if (alive) setTemplateError(error.message); }); return () => { alive = false; controller.abort(); }; } }, [templateOpen, view?.canEdit]);
  const apply = (template: WorkflowTemplate) => {
    if (!view?.canEdit || busy) return;
    try { const next = appendWorkspaceTemplate(nodes, regions, template, randomId); setNodes(next.nodes); setRegions(next.regions); setSelectionValue(next.ids); setSelectedValue(next.ids[next.ids.length - 1] || ''); setTemplateOpen(false); setArea(null); setNotice('Șablon adăugat într-un spațiu liber, ca elemente independente. Salvează workflow-ul după verificare.'); setTemplateError(''); }
    catch (error) { setTemplateError(error instanceof Error ? error.message : 'Șablonul nu a putut fi adăugat.'); }
  };
  const saveTemplate = async (template?: WorkflowTemplate, rename?: string) => {
    if (!view?.canEdit || busy) return;
    setBusy(true); busyRef.current = true; setTemplateError('');
    try { const part = selectedWorkspaceTemplate(nodes, regions, selection); await workflowRequest({ action: 'saveTemplate', name: rename || templateName, nodes: template?.nodes || cleanNodes(part.nodes), regions: template?.regions || part.regions, ...(template ? { id: template.id, revision: template.revision } : {}) }); loadTemplates(); setTemplateName(''); setNotice('Șablon salvat pentru firmă. Comenzile existente își păstrează copiile proprii.'); }
    catch (error) { setTemplateError(error instanceof Error ? error.message : 'Șablonul nu a fost salvat.'); }
    finally { setBusy(false); busyRef.current = false; }
  };
  const selectedNode = nodes.find(node => node.id === selected);
  const selectedRegion = regions.find(region => region.id === selected);
  const selectedItems = [...nodes, ...regions].filter(item => selection.includes(item.id));
  const allLocked = selectedItems.length > 0 && selectedItems.every(item => item.locked);
  const rectFor = (id: string): (WorkspaceRect & { id: string }) | null => {
    const region = regions.find(item => item.id === id); if (region) return region;
    const node = nodes.find(item => item.id === id); if (!node) return null;
    const element = canvas.current?.querySelector<HTMLElement>(`[data-workflow-node="${id}"]`);
    return { id, ...workspaceNodeRect(node), ...(element ? { width: element.offsetWidth, height: element.offsetHeight } : {}) };
  };
  const point = (event: { clientX: number; clientY: number }) => { const rect = canvas.current!.getBoundingClientRect(); return { x: Math.max(0, Math.min(6000, (event.clientX - rect.left) / zoom)), y: Math.max(0, Math.min(6000, (event.clientY - rect.top) / zoom)) }; };
  const beginMove = (event: ReactPointerEvent<HTMLElement>, item: WorkflowNode | WorkflowRegion) => {
    if (event.button !== 0 || !view?.canEdit || busy || event.shiftKey || connect) return;
    const ids = selection.includes(item.id) ? expandWorkspaceSelection(selection, nodes, regions) : expandWorkspaceSelection([item.id], nodes, regions);
    if ([...nodes, ...regions].some(element => ids.includes(element.id) && element.locked)) { setNotice('Selecția conține elemente blocate. Deblochează-le înainte de mutare.'); return; }
    const clone = (event.ctrlKey || event.metaKey) && 'machineId' in item;
    if (clone && nodes.length >= 40) { setError('Workflow-ul poate avea maximum 40 de cartonașe.'); return; }
    event.currentTarget.setPointerCapture(event.pointerId);
    if (!event.ctrlKey && !event.metaKey) { if (!selection.includes(item.id)) setSelectionValue(ids); setSelectedValue(item.id); } setArea(null);
    movement.current = { id: item.id, sourceId: item.id, clone, cloned: false, clientX: event.clientX, clientY: event.clientY, x: item.x, y: item.y, moved: false, origins: ids.map(rectFor).filter((rect): rect is WorkspaceRect & { id: string } => !!rect) };
  };
  const moveElements = (event: ReactPointerEvent<HTMLElement>, sourceId: string) => {
    const drag = movement.current; if (!drag || drag.sourceId !== sourceId) return;
    if (Math.hypot(event.clientX - drag.clientX, event.clientY - drag.clientY) < 4 && !drag.moved) return;
    drag.moved = true;
    const dx = (event.clientX - drag.clientX) / zoom, dy = (event.clientY - drag.clientY) / zoom;
    if (drag.clone) {
      if (!drag.cloned) { const node = nodes.find(node => node.id === sourceId); if (!node) return; const id = cloneNode(node, drag.x + dx, drag.y + dy); if (!id) return; drag.id = id; drag.cloned = true; }
      else setNodes(old => old.map(node => node.id === drag.id ? { ...node, x: workflowCoordinate(drag.x + dx, snap), y: workflowCoordinate(drag.y + dy, snap) } : node));
      return;
    }
    const delta = workspaceDelta(drag.origins, dx, dy, snap, drag);
    const positions = new Map(drag.origins.map(rect => [rect.id, { x: rect.x + delta.x, y: rect.y + delta.y }]));
    setNodes(old => old.map(node => positions.has(node.id) ? { ...node, ...positions.get(node.id)! } : node));
    setRegions(old => old.map(region => positions.has(region.id) ? { ...region, ...positions.get(region.id)! } : region));
  };
  const finishMove = () => { const drag = movement.current; if (drag?.moved) cloneClick.current = { id: drag.sourceId, until: Date.now() + 300 }; movement.current = null; };
  const cancelMove = () => {
    const drag = movement.current; if (!drag) return;
    if (drag.cloned) { setNodes(old => old.filter(node => node.id !== drag.id)); setSelected(drag.sourceId); }
    else { const positions = new Map(drag.origins.map(rect => [rect.id, { x: rect.x, y: rect.y }])); setNodes(old => old.map(node => positions.has(node.id) ? { ...node, ...positions.get(node.id)! } : node)); setRegions(old => old.map(region => positions.has(region.id) ? { ...region, ...positions.get(region.id)! } : region)); }
    movement.current = null;
  };
  const clickElement = (id: string, event: { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }) => {
    if (cloneClick.current?.id === id && cloneClick.current.until > Date.now()) { cloneClick.current = null; return; }
    setArea(null);
    if ((event.ctrlKey || event.metaKey) && !event.shiftKey) { selectIds(selection.includes(id) ? selection.filter(key => key !== id && !([...nodes, ...regions].find(item => item.id === id)?.groupId && [...nodes, ...regions].find(item => item.id === key)?.groupId === [...nodes, ...regions].find(item => item.id === id)?.groupId)) : [...selection, id], id); return; }
    if (((event.shiftKey && selected !== id) || connect && connect !== id) && nodes.some(node => node.id === id)) { link(connect || selected, id); return; }
    setSelected(id); setEdge(null);
  };
  const groupSelection = (ungroup = false) => {
    if (!view?.canEdit || busy || !selection.length) return;
    const groups = new Set(selectedItems.map(item => item.groupId).filter(Boolean)), groupId = ungroup ? undefined : randomId();
    const update = <T extends { id: string; groupId?: string }>(item: T) => selection.includes(item.id) || ungroup && groups.has(item.groupId) ? { ...item, groupId } : item;
    setNodes(old => old.map(update)); setRegions(old => old.map(update));
  };
  const toggleLock = () => { if (!view?.canEdit || busy) return; setNodes(old => old.map(node => selection.includes(node.id) ? { ...node, locked: !allLocked } : node)); setRegions(old => old.map(region => selection.includes(region.id) ? { ...region, locked: !allLocked } : region)); };
  const createRegion = (drawn?: WorkspaceRect) => {
    if (!view?.canEdit || busy) return;
    if (regions.length >= 20) { setError('Workspace-ul conține deja 20 de zone.'); return; }
    const rects = selection.map(rectFor).filter((rect): rect is WorkspaceRect & { id: string } => !!rect), bounds = workspaceBounds(rects);
    const box = drawn || area || { x: Math.max(0, bounds.x - 24), y: Math.max(0, bounds.y - 36), width: bounds.width + 48, height: bounds.height + 60 };
    const width = Math.max(160, Math.min(6000, box.width)), height = Math.max(100, Math.min(6000, box.height)), id = randomId();
    focusZoneTitle.current = id;
    setRegions(old => [...old, { id, title: 'Produs / zonă', color: '#0d5f66', x: Math.max(0, Math.min(6000 - width, box.x)), y: Math.max(0, Math.min(6000 - height, box.y)), width, height }]);
    setSelectionValue([...selection, id]); setSelectedValue(id); setArea(null); setTemplateOpen(false); setNotice('Zona a fost adăugată. Definește titlul și culoarea; o poți grupa cu elementele selectate.');
  };
  const pasteImages = async (event: ReactClipboardEvent<HTMLDialogElement>) => {
    const files = Array.from(event.clipboardData.items).filter(item => item.kind === 'file' && item.type.startsWith('image/')).map(item => item.getAsFile()).filter((file): file is File => !!file);
    if (!files.length || (event.target as HTMLElement).closest('input,textarea,select,[contenteditable=true]')) return;
    event.preventDefault(); event.stopPropagation();
    if (!view?.canEdit || busyRef.current) return;
    if (regions.length + files.length > 20 || regions.filter(region => region.imageId).length + files.length > 8) { setError('Workspace-ul poate conține maximum 8 imagini și 20 de zone/imagini în total.'); return; }
    busyRef.current = true; setBusy(true); setError('');
    let working = [...regions]; const ids: string[] = [];
    try {
      for (const file of files) {
        const prepared = await prepareWorkflowImage(file), width = Math.max(120, Math.min(480, prepared.width)), height = Math.max(100, Math.min(650, width * prepared.height / prepared.width));
        const position = freeWorkspacePosition({ x: 0, y: 0, width, height }, [...nodes.map(workspaceNodeRect), ...working], { x: ((viewport.current?.scrollLeft || 0) + 40) / zoom, y: ((viewport.current?.scrollTop || 0) + 40) / zoom });
        const uploaded = await uploadWorkflowImage(view.root, prepared.file), id = randomId();
        working = [...working, { id, imageId: uploaded.id, title: 'Captură ' + (working.filter(region => region.imageId).length + 1), color: '#64748b', ...position, width, height }]; ids.push(id); setImageData(old => ({ ...old, [uploaded.id]: uploaded.data }));
        setRegions(working); setSelectionValue([id]); setSelectedValue(id); setTemplateOpen(false); setArea(null);
      }
      setNotice('Imagine adăugată. O poți muta și redimensiona; apasă Salvează pentru a păstra poziția în workflow.');
    } catch (error) { setError(error instanceof Error ? error.message : 'Imaginea nu a putut fi adăugată.'); }
    finally { busyRef.current = false; setBusy(false); }
  };
  const exportPdf = async () => {
    if (!view || (!nodes.length && !regions.length) || pdfBusy) return;
    setPdfBusy(true); setError('');
    try { const { exportWorkflowPdf } = await import('@/lib/workflowPdf'); exportWorkflowPdf({ title: view.title, orderNumber: view.number, client: view.client, nodes: cleanNodes(nodes), regions, images: imageData, machines: view.machines, runtime: view.nodes, draft: dirty }); }
    catch (error) { setError(error instanceof Error ? error.message : 'Workflow-ul nu a putut fi exportat.'); }
    finally { setPdfBusy(false); }
  };
  const width = Math.max(1800, ...nodes.map(node => node.x + 300), ...regions.map(region => region.x + region.width + 80)), height = Math.max(900, ...nodes.map(node => node.y + 220), ...regions.map(region => region.y + region.height + 80));
  return <dialog ref={dialog} aria-modal="true" aria-label="Workflow vizual" onPaste={event => { void pasteImages(event); }} onCancel={e => { e.preventDefault(); close(); }} onKeyDown={e => {
    e.stopPropagation(); const typing = (e.target as HTMLElement).matches('input,textarea,select,[contenteditable=true]');
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); void save(); }
    if (typing) return;
    if (e.key === 'Escape' && marqueeDrag.current) { e.preventDefault(); marqueeDrag.current = null; setMarquee(null); setArea(null); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); selectIds([...nodes, ...regions].map(item => item.id)); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'g') { e.preventDefault(); groupSelection(e.shiftKey); return; }
    if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'l') { e.preventDefault(); toggleLock(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && selected) { e.preventDefault(); const node = nodes.find(item => item.id === selected); if (node) cloneNode(node); }
    if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'g' && view?.canEdit && !busy) { e.preventDefault(); setSnap(value => !value); }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(); }
    if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'e' && nodes.some(node => node.id === selected)) { e.preventDefault(); setConnect(selected); }
    if (e.key === 'Escape' && (connect || selected || edge)) { e.preventDefault(); setConnect(''); setSelected(''); setEdge(null); }
  }} className="m-auto h-[94dvh] w-[97vw] max-w-[1700px] overflow-hidden rounded-xl border bg-slate-50 p-0 shadow-2xl backdrop:bg-slate-950/50">
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex flex-wrap items-center gap-2 border-b bg-white px-3 py-2"><GitBranch size={18} className="text-indigo-600"/><div className="mr-auto min-w-0"><h2 className="text-sm font-bold">Workflow</h2><p className="max-w-[60vw] truncate text-xs text-slate-500">{view?.title || 'Se încarcă…'}</p></div><button type="button" aria-label="Exportă workflow PDF" title="Exportă schema afișată, inclusiv modificările nesalvate" disabled={!view || (!nodes.length && !regions.length) || busy || pdfBusy} onClick={() => void exportPdf()} className="flex items-center gap-1 rounded border px-2 py-1.5 text-xs disabled:opacity-40"><FileDown size={13}/>{pdfBusy ? 'Se exportă…' : 'PDF'}</button>{view?.canEdit && <><button type="button" disabled={busy} onClick={() => setTemplateOpen(value => !value)} className="flex items-center gap-1 rounded border px-2 py-1.5 text-xs"><LayoutTemplate size={13}/>Șabloane</button><button type="button" disabled={busy || stale} onClick={() => void save()} className="flex items-center gap-1 rounded bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"><Save size={13}/>{busy ? 'Se salvează…' : 'Salvează'}</button></>}<button type="button" disabled={busy} onClick={close} aria-label="Închide workflow" className="rounded border p-1.5"><X size={16}/></button></header>
      {stale && <div role="alert" className="flex items-center justify-between gap-2 bg-amber-50 px-3 py-1 text-xs text-amber-800">Workflow-ul sau programările s-au schimbat. Draftul tău este păstrat.<button type="button" disabled={busy} onClick={reload} className="underline">Reîncarcă</button></div>}
      {error && <div role="alert" className="bg-red-50 px-3 py-1 text-xs text-red-700">{error} {!view && <button type="button" onClick={reload} className="underline">Reîncearcă</button>}</div>}{notice && <p role="status" className="bg-emerald-50 px-3 py-1 text-xs text-emerald-700">{notice}</p>}
      <div className="grid shrink-0 grid-flow-col grid-rows-2 auto-cols-max items-center gap-1 overflow-x-auto border-b bg-indigo-50/60 p-2" aria-label="Biblioteca de departamente">{view?.canEdit && <button type="button" draggable={!busy} onDragStart={event => event.dataTransfer.setData(MIME, '__dummy__')} aria-label="Adaugă DUMMY în workflow" disabled={busy || nodes.length >= 40} onClick={() => addDummy()} className="inline-flex shrink-0 items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-xs font-bold text-amber-800"><Plus size={12}/>DUMMY</button>}{view?.machines.map(machine => <div key={machine.id} draggable={view.canEdit && !busy} onDragStart={e => e.dataTransfer.setData(MIME, machine.id)} className="flex shrink-0 items-center gap-1 rounded border bg-white px-2 py-1 text-xs"><span className="h-2 w-2 rounded-full" style={{ background: machine.color }}/><span>{machine.name}</span>{view.canEdit && <button type="button" aria-label={`Adaugă ${machine.name} în workflow`} disabled={busy} onClick={() => add(machine.id)} className="rounded p-0.5 text-indigo-600"><Plus size={12}/></button>}</div>)}</div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b bg-white px-3 py-1 text-[11px] text-slate-500"><span>Trage departamentul sau apasă + · Ctrl+V pe fundal: imagine · Ctrl + tragere / Ctrl+D: clonă · Shift + click: leagă de selecție · E: conectează · Delete: șterge · Ctrl+S: salvează · Rotița: zoom · Buton mijloc + tragere: pan · G: snap</span><button type="button" disabled={!view?.canEdit || busy} onClick={() => { try { const next = arrangeWorkspace(nodes, regions); setNodes(next.nodes); setRegions(next.regions); setError(''); } catch (error) { setError(error instanceof Error ? error.message : 'Aranjarea nu a reusit.'); } }} className="ml-auto inline-flex items-center gap-1 text-indigo-600"><WandSparkles size={11}/>Aranjează</button><button type="button" aria-label="Snap pe grilă invizibilă" aria-pressed={snap} disabled={!view?.canEdit || busy} title="G: aliniază la 20 px când adaugi sau muți o operație" onClick={() => setSnap(value => !value)} className={`inline-flex items-center gap-1 rounded border px-1.5 py-1 ${snap ? 'border-indigo-300 bg-indigo-50 text-indigo-700' : 'text-slate-500'}`}><Grid3X3 size={12}/>Snap {snap ? 'ON' : 'OFF'}</button><button type="button" aria-label="Micșorează schema" onClick={() => changeZoom(zoom - .1)}><ZoomOut size={13}/></button><span data-workflow-zoom>{Math.round(zoom * 100)}%</span><button type="button" aria-label="Mărește schema" onClick={() => changeZoom(zoom + .1)}><ZoomIn size={13}/></button></div>
      {connect && <p className="bg-indigo-100 px-3 py-1 text-xs text-indigo-700">Selectează operația următoare sau apasă Esc pentru anulare.</p>}
      <div className="flex flex-wrap items-center gap-2 border-b bg-white px-3 py-1 text-[11px]">
        <span data-workflow-selection-count className="text-slate-500">{selection.length} selectate</span>
        <button type="button" disabled={!view?.canEdit || busy || regions.length >= 20} onClick={() => createRegion()} className="rounded border px-2 py-1 text-indigo-700">Zonă colorată</button>
        <button type="button" disabled={!view?.canEdit || busy || selection.length < 2} onClick={() => groupSelection()} className="rounded border px-2 py-1">Grupează</button>
        <button type="button" disabled={!view?.canEdit || busy || !selectedItems.some(item => item.groupId)} onClick={() => groupSelection(true)} className="rounded border px-2 py-1">Degrupează</button>
        <button type="button" disabled={!view?.canEdit || busy || !selection.length} onClick={toggleLock} className="rounded border px-2 py-1">{allLocked ? 'Deblochează' : 'Blochează'}</button>
        <span className="text-slate-400">Trage pe fundal: selecție · Ctrl+tragere pe fundal: zonă · Shift+marquee: extinde · Ctrl+click: adaugă/scoate · Ctrl+G: grup · Ctrl+Shift+G: separă · L: blocare</span>
      </div>
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <div ref={viewport} data-workflow-viewport className="min-h-[260px] min-w-0 flex-1 overflow-auto overscroll-contain" style={{ cursor: panning ? 'grabbing' : undefined }} onPointerDown={startPan} onAuxClick={event => { if (event.button === 1) event.preventDefault(); }}>
          <div style={{ width: width * zoom, height: height * zoom }}><div ref={canvas} tabIndex={0} aria-label="Spațiu de lucru workflow" className="relative origin-top-left outline-none" style={{ width, height, transform: `scale(${zoom})` }} onDragOver={e => { if (view?.canEdit) e.preventDefault(); }} onDrop={e => { e.preventDefault(); const rect = canvas.current!.getBoundingClientRect(); const token = e.dataTransfer.getData(MIME), x = (e.clientX - rect.left) / zoom, y = (e.clientY - rect.top) / zoom; if (token === '__dummy__') addDummy(x, y); else add(token, x, y); }} onPointerDown={event => { if (event.button !== 0 || event.target !== event.currentTarget || !view) return; event.preventDefault(); event.currentTarget.focus({ preventScroll: true }); event.currentTarget.setPointerCapture(event.pointerId); const p = point(event); marqueeDrag.current = { ...p, base: event.shiftKey && !event.ctrlKey && !event.metaKey ? selection : [], moved: false, zone: !!view.canEdit && !busy && (event.ctrlKey || event.metaKey) }; setEdge(null); }}
            onPointerMove={event => { const drag = marqueeDrag.current; if (!drag) return; const p = point(event), rect = { x: Math.min(drag.x, p.x), y: Math.min(drag.y, p.y), width: Math.abs(p.x - drag.x), height: Math.abs(p.y - drag.y) }; if (rect.width + rect.height < 4 && !drag.moved) return; drag.moved = true; setMarquee(rect); setArea(rect); const ids = nodes.filter(node => { const box = rectFor(node.id); return box && workspaceIntersects(rect, box); }).map(node => node.id); ids.push(...regions.filter(region => workspaceContains(rect, region)).map(region => region.id)); selectIds([...drag.base, ...ids]); }}
            onPointerUp={event => { const drag = marqueeDrag.current; if (drag?.moved) { skipCanvasClick.current = Date.now() + 300; if (drag.zone) { const p = point(event); createRegion({ x: Math.min(drag.x, p.x), y: Math.min(drag.y, p.y), width: Math.abs(p.x - drag.x), height: Math.abs(p.y - drag.y) }); } } marqueeDrag.current = null; setMarquee(null); }} onPointerCancel={() => { marqueeDrag.current = null; setMarquee(null); setArea(null); }}
            onClick={event => { if (event.target !== event.currentTarget) return; if (skipCanvasClick.current > Date.now()) { skipCanvasClick.current = 0; return; } setSelected(''); setEdge(null); }}>
            {regions.map(region => <div key={region.id} data-workflow-region={region.id} className={`absolute ${region.imageId ? 'pointer-events-auto cursor-grab' : `pointer-events-none rounded-xl border-2 ${selection.includes(region.id) ? 'ring-2 ring-indigo-500' : ''}`}`} style={{ left: region.x, top: region.y, width: region.width, height: region.height, backgroundColor: region.imageId ? 'transparent' : `${region.color}18`, borderColor: region.imageId ? undefined : `${region.color}99`, touchAction: region.imageId ? 'none' : undefined }} onPointerDown={event => { if (region.imageId) { event.stopPropagation(); beginMove(event, region); } }} onPointerMove={event => { if (region.imageId) moveElements(event, region.id); }} onPointerUp={() => { if (region.imageId) finishMove(); }} onPointerCancel={() => { if (region.imageId) cancelMove(); }} onClick={event => { if (region.imageId) { event.stopPropagation(); clickElement(region.id, event); canvas.current?.focus({ preventScroll: true }); } }}>
              {region.imageId && (imageData[region.imageId] ? <NextImage unoptimized width={Math.round(region.width)} height={Math.round(region.height)} data-workflow-image alt={region.title} src={imageData[region.imageId]} draggable={false} className="pointer-events-none absolute inset-0 h-full w-full object-contain"/> : <div className="absolute inset-x-2 top-10 text-center text-xs text-slate-500">{imageErrors[region.imageId] || 'Se încarcă imaginea...'}{imageErrors[region.imageId] && <button type="button" onClick={() => { setImageErrors({}); setImageAttempt(value => value + 1); }} className="pointer-events-auto ml-1 underline">Reîncearcă</button>}</div>)}
              {!region.imageId && <button type="button" data-workflow-region-title className="pointer-events-auto absolute z-20 left-1/2 top-1 max-w-[90%] -translate-x-1/2 cursor-grab rounded bg-white/90 px-3 py-1 text-center text-xs font-bold" style={{ color: region.color }} onPointerDown={event => beginMove(event, region)} onPointerMove={event => moveElements(event, region.id)} onPointerUp={finishMove} onPointerCancel={cancelMove} onClick={event => { event.stopPropagation(); clickElement(region.id, event); }} onDoubleClick={event => { event.stopPropagation(); setSelectionValue([region.id]); setSelectedValue(region.id); }}>{region.locked ? '' : ''}{region.title}</button>}
              {view?.canEdit && (!region.imageId || selection.includes(region.id)) && <span role="separator" aria-label={`Redimensionează zona ${region.title}`} className="pointer-events-auto absolute z-20 bottom-0 right-0 h-4 w-4 cursor-nwse-resize rounded-br border-b-4 border-r-4" style={{ borderColor: region.color }} onPointerDown={event => { event.stopPropagation(); if (event.button !== 0 || busy || region.locked || [...nodes, ...regions].some(item => region.groupId && item.groupId === region.groupId && item.locked)) return; event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); resizeRegion.current = { id: region.id, x: event.clientX, y: event.clientY, width: region.width, height: region.height }; }} onPointerMove={event => { const drag = resizeRegion.current; if (!drag || drag.id !== region.id) return; let width = drag.width + (event.clientX - drag.x) / zoom, height = drag.height + (event.clientY - drag.y) / zoom; if (snap) { width = Math.round(width / 20) * 20; height = Math.round(height / 20) * 20; } setRegions(old => old.map(item => item.id === region.id ? { ...item, width: Math.min(6000 - item.x, Math.max(120, width)), height: Math.min(6000 - item.y, Math.max(80, height)) } : item)); }} onPointerUp={() => { resizeRegion.current = null; }} onPointerCancel={() => { const drag = resizeRegion.current; if (drag) setRegions(old => old.map(item => item.id === drag.id ? { ...item, width: drag.width, height: drag.height } : item)); resizeRegion.current = null; }} onClick={event => event.stopPropagation()}/>}
            </div>)}
            <svg className="pointer-events-none absolute inset-0" width={width} height={height}><defs><marker id="workflow-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#0d5f66"/></marker></defs>{nodes.flatMap(to => to.incoming.map(fromId => { const from = nodes.find(node => node.id === fromId); if (!from) return null; const sx = from.x + NODE_WIDTH, sy = from.y + NODE_HEIGHT / 2, tx = to.x, ty = to.y + NODE_HEIGHT / 2, curve = Math.max(70, Math.abs(tx - sx) / 2), d = `M${sx},${sy} C${sx + curve},${sy} ${tx - curve},${ty} ${tx},${ty}`; return <g key={`${from.id}:${to.id}`}><path d={d} fill="none" stroke={edge?.from === from.id && edge.to === to.id ? '#f43f5e' : '#818cf8'} strokeWidth={2} markerEnd="url(#workflow-arrow)"/><path d={d} fill="none" stroke="transparent" strokeWidth={16} style={{ pointerEvents: 'stroke', cursor: 'pointer' }} onClick={e => { e.stopPropagation(); setEdge({ from: from.id, to: to.id }); setSelected(''); canvas.current?.focus({preventScroll:true}); }}/></g>; }))}</svg>
            {nodes.map(node => { const machine = view?.machines.find(item => item.id === node.machineId), runtime = view?.nodes.find(item => item.id === node.id), planned = !!runtime?.scheduled, missing = !!runtime?.missing, dummy = node.kind === 'dummy'; return <div key={node.id} data-workflow-node={node.id} style={{ left: node.x, top: node.y, width: NODE_WIDTH, minHeight: NODE_HEIGHT, borderLeftColor: dummy ? workflowDummyColor(node.dummyState) : machine?.color || '#94a3b8', borderColor: dummy ? workflowDummyColor(node.dummyState) : undefined, backgroundColor: dummy ? `${workflowDummyColor(node.dummyState)}08` : undefined, touchAction: 'none' }} className={`absolute z-10 select-none rounded-lg border border-l-4 bg-white shadow-sm ${selection.includes(node.id) ? 'ring-2 ring-indigo-500' : ''} ${dummy ? '' : !planned ? 'border-dashed' : ''}`} onDoubleClick={e => { e.stopPropagation(); setSelectionValue([node.id]); setSelectedValue(node.id); }} onClick={e => { e.stopPropagation(); clickElement(node.id, e); canvas.current?.focus({preventScroll:true}); }}>
              <button type="button" aria-label={`Intrare ${node.label}`} title="Conectează operația selectată la aceasta" className="absolute -left-2 top-[55px] h-4 w-4 rounded-full border-2 border-white bg-indigo-400" onClick={e => { e.stopPropagation(); if (connect || selected) link(connect || selected, node.id); else setSelected(node.id); }}/>
              {node.locked && <span aria-label="Poziție blocată" className="pointer-events-none absolute right-2 top-1 text-[11px]"><Lock size={16} aria-hidden="true"/></span>}
              <div className="cursor-grab p-2" onPointerDown={event => beginMove(event, node)} onPointerMove={event => moveElements(event, node.id)} onPointerUp={finishMove} onPointerCancel={cancelMove}><p className="text-[11px] font-bold text-indigo-600">{dummy ? 'DUMMY' : machine?.name || 'Departament indisponibil'}</p><p className="mt-1 break-words text-xs font-semibold text-slate-800">{node.label}</p><p className={`mt-2 text-[11px] ${missing ? 'text-amber-700' : !planned ? 'font-semibold text-slate-500' : runtime?.problem ? 'text-red-600' : runtime?.status === 'finished' ? 'text-indigo-600' : 'text-emerald-700'}`}>{dummy ? `DUMMY · ${workflowDummyLabel(node.dummyState)}` : missing ? 'De verificat' : !planned && !runtime?.manualProgress ? (workflowRequiresScheduling(node) ? '◷ Neprogramat' : 'Fără programare') : `${runtime?.start ? runtime.start + ' · ' : ''}${runtime?.progress}% · ${runtime?.status === 'finished' ? 'Terminat' : runtime?.status === 'running' ? 'În lucru' : runtime?.status === 'paused' ? 'Pauză' : planned ? 'Programat' : 'Neînceput'}${!planned ? ' · Fără programare' : ''}`}</p>{node.instructions.trim() && <p data-workflow-node-instructions title={node.instructions} className="mt-1 whitespace-pre-wrap break-words text-[11px] leading-snug text-slate-600 line-clamp-2">{node.instructions}</p>}{!dummy && workflowRequiresScheduling(node) && runtime?.dependency.state !== 'none' && runtime?.dependency && <p className="mt-1 truncate text-[11px] text-amber-700" title={dependencyStatusText(runtime.dependency)}>{dependencyStatusText(runtime.dependency)}</p>}</div>
              <div className="mx-2 mb-2 space-y-1 text-[11px] text-slate-600" onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()}>
                <label className="flex items-center gap-1.5"><input type="checkbox" aria-label={`Afișează ${dummy ? 'DUMMY' : 'departament'} în calendar: ${node.label}`} disabled={!view?.canEdit || busy} checked={workflowShowsOnCalendar(node)} onChange={event => setNodes(old => old.map(item => item.id === node.id ? { ...item, showOnCalendar: event.target.checked } : item))}/>Afișează în calendar</label>
                <label className="flex items-center gap-1.5" title={dummy ? 'Marcaj de urmărire; DUMMY nu creează o programare pe departament.' : 'Debifarea nu șterge programările existente.'}><input type="checkbox" aria-label={`Necesită programare: ${node.label}`} disabled={!view?.canEdit || busy} checked={workflowRequiresScheduling(node)} onChange={event => setNodes(old => old.map(item => item.id === node.id ? { ...item, requiresScheduling: event.target.checked } : item))}/>Necesită programare</label>
              </div>
              <button type="button" aria-label={`Ieșire ${node.label}`} title="Conectează spre următoarea operație" className="absolute -right-2 top-[55px] h-4 w-4 rounded-full border-2 border-white bg-indigo-600" onClick={e => { e.stopPropagation(); setSelected(node.id); setConnect(node.id); }}/>
            </div>; })}
            {marquee && <div data-workflow-marquee className="pointer-events-none absolute z-30 border border-indigo-500 bg-indigo-500/10" data-workflow-drawing-zone={marqueeDrag.current?.zone || undefined} style={{ left: marquee.x, top: marquee.y, width: marquee.width, height: marquee.height }}>{marqueeDrag.current?.zone && <span className="bg-indigo-600 px-1.5 py-0.5 text-[11px] text-white">Zonă colorată</span>}</div>}
            {!nodes.length && !regions.length && view && <p className="pointer-events-none absolute left-10 top-10 max-w-sm text-sm text-slate-500">Adaugă departamentele din bara de sus. Le poți repeta pentru operații diferite și conecta în ramuri paralele.</p>}
          </div></div>
        </div>
        <aside className="max-h-[35dvh] w-full shrink-0 space-y-3 overflow-y-auto border-t bg-white p-3 text-xs md:max-h-none md:w-72 md:border-l md:border-t-0">
          {templateOpen && view?.canEdit ? <><h3 className="font-bold">Șabloane workflow</h3>{templateError && <p role="alert" className="text-red-700">{templateError}</p>}<div className="space-y-2">{templates.map(template => <div key={template.id} className="rounded border p-2"><button type="button" disabled={busy} onClick={() => apply(template)} className="font-semibold text-indigo-700">{template.name}</button><p className="text-[11px] text-slate-400">{template.nodes.length} cartonașe · {template.regions?.length || 0} zone</p><div className="mt-1 flex gap-2"><button type="button" disabled={busy} onClick={() => { const name = window.prompt('Numele șablonului', template.name); if (name?.trim()) void saveTemplate(template, name.trim()); }} className="text-[11px] underline">Redenumește</button><button type="button" disabled={busy} onClick={() => { if (window.confirm(`Ștergi șablonul „${template.name}”? Lucrările existente rămân intacte.`)) void workflowRequest({ action: 'deleteTemplate', id: template.id, revision: template.revision }).then(loadTemplates).catch(error => setTemplateError(error.message)); }} className="text-[11px] text-red-600 underline">Șterge</button></div></div>)}</div><label className="block border-t pt-2">{selection.length ? 'Salvează DOAR selecția ca șablon' : 'Salvează schema ca șablon'}<input aria-label="Nume șablon workflow" value={templateName} maxLength={100} onChange={e => setTemplateName(e.target.value)} className="mt-1 w-full rounded border p-2"/></label><button type="button" disabled={busy || !templateName.trim() || !nodes.length && !regions.length || !!selection.length && !selectedItems.length} onClick={() => void saveTemplate()} className="rounded border px-3 py-1.5 font-semibold text-indigo-700 disabled:opacity-40">{selection.length ? 'Salvează selecția ca șablon' : 'Salvează șablon'}</button></> : selectedRegion ? <><h3 className="font-bold">{selectedRegion.imageId ? 'Imagine' : 'Zonă colorată'}</h3>{!selectedRegion.imageId && <label className="block">Denumire zonă<input ref={zoneTitleInput} aria-label="Denumire zonă workflow" readOnly={!view?.canEdit} disabled={busy} maxLength={120} value={selectedRegion.title} onChange={event => setRegions(old => old.map(region => region.id === selectedRegion.id ? { ...region, title: event.target.value } : region))} className="mt-1 w-full rounded border p-2"/></label>}{!selectedRegion.imageId && <><label className="block">Culoare fundal<input aria-label="Culoare zonă workflow" type="color" disabled={!view?.canEdit || busy} value={selectedRegion.color} onChange={event => setRegions(old => old.map(region => region.id === selectedRegion.id ? { ...region, color: event.target.value } : region))} className="mt-1 h-9 w-full rounded border"/></label><div><p className="mb-1 text-[11px] text-slate-500">Culori folosite în workspace</p><div className="flex flex-wrap gap-1.5" aria-label="Culori folosite în workspace">{[...new Set(regions.filter(region => !region.imageId).map(region => region.color.toLowerCase()))].map(color => <button key={color} type="button" aria-label={`Folosește culoarea ${color}`} title={color} aria-pressed={selectedRegion.color.toLowerCase() === color} disabled={!view?.canEdit || busy} onClick={() => setRegions(old => old.map(region => region.id === selectedRegion.id ? { ...region, color } : region))} className={`h-6 w-6 rounded border-2 ${selectedRegion.color.toLowerCase() === color ? 'border-slate-900 ring-1 ring-white' : 'border-white shadow-sm'}`} style={{ backgroundColor: color }}/>)}</div></div></>}<p className="text-[11px] text-slate-500">{selectedRegion.imageId ? 'Trage imaginea pentru mutare. Selectează imaginea și trage colțul din dreapta jos pentru redimensionare.' : 'Trage titlul pentru mutare sau colțul din dreapta jos pentru dimensiune. Grupează zona cu lucrările ei pentru a le muta împreună.'}</p><button type="button" disabled={!view?.canEdit || busy} onClick={remove} className="text-red-600">Șterge selecția</button></> : selectedNode ? <><h3 className="font-bold">{selectedNode.kind === 'dummy' ? 'Cartonaș DUMMY' : 'Operația selectată'}</h3>{selectedNode.kind === 'dummy' && <p className="text-amber-800">Reper vizual. Nu necesită programare sau finalizare.</p>}<label className="block">Denumire<input aria-label="Denumire operație workflow" readOnly={!view?.canEdit} disabled={busy} maxLength={120} value={selectedNode.label} onChange={e => setNodes(old => old.map(node => node.id === selected ? { ...node, label: e.target.value } : node))} className="mt-1 w-full rounded border p-2"/></label><label className="block">Instrucțiuni pentru operator<textarea aria-label="Instrucțiuni workflow" readOnly={!view?.canEdit} disabled={busy} rows={5} maxLength={1000} value={selectedNode.instructions} onChange={e => setNodes(old => old.map(node => node.id === selected ? { ...node, instructions: e.target.value } : node))} className="mt-1 w-full rounded border p-2"/></label>{view?.canEdit && selectedNode.kind !== 'dummy' && workflowRequiresScheduling(selectedNode) && !selectedNode.binding && <div className="space-y-2 border-t pt-2"><p className="font-semibold">Planifică operația</p><input aria-label="Workflow de la" type="date" value={start} onChange={e => { setStart(e.target.value); if (e.target.value > end) setEnd(e.target.value); }} className="w-full rounded border p-2"/><input aria-label="Workflow până la" type="date" value={end} min={start} onChange={e => setEnd(e.target.value)} className="w-full rounded border p-2"/><button type="button" disabled={busy || dirty || !view.saved || stale} onClick={() => void schedule()} className="rounded bg-indigo-600 px-3 py-1.5 font-semibold text-white disabled:opacity-40">Planifică pe departament</button>{dirty && <p className="text-[11px] text-amber-700">Salvează schema înainte de programare.</p>}</div>}{selectedNode.incoming.filter(id=>!nodes.some(node=>node.id===id)).map(id=><button key={id} type="button" disabled={!view?.canEdit} onClick={()=>setNodes(old=>old.map(node=>node.id===selected?{...node,incoming:node.incoming.filter(value=>value!==id)}:node))} className="block text-amber-700 underline">Elimină o legătură către o etapă dispărută</button>)}{selectedNode.binding && <p className="text-[11px] text-slate-500">Perioada, progresul și starea se modifică din calendar sau modul operator. Salvarea schemei le păstrează.</p>}{view?.canEdit && <button type="button" aria-label="Clonează operația" title="Ctrl+D sau Ctrl + tragere" disabled={busy || nodes.length >= 40} onClick={() => cloneNode(selectedNode)} className="mr-3 inline-flex items-center gap-1 text-indigo-700 disabled:opacity-40"><Copy size={13}/>Clonează</button>}{view?.canEdit && <button type="button" disabled={busy} onClick={remove} className="inline-flex items-center gap-1 text-red-600"><Trash2 size={13}/>Șterge operația</button>}</> : <><h3 className="font-bold">Construiește traseul lucrării</h3><p>Selectează o operație pentru instrucțiuni și programare.</p><p>Două ramuri pot rula în paralel. O operație cu două intrări le așteaptă pe amândouă.</p>{edge && view?.canEdit && <button type="button" onClick={remove} className="text-red-600 underline">Șterge legătura selectată</button>}</>}
          <p className="border-t pt-2 text-[11px] text-slate-400">{dirty ? 'Modificări nesalvate' : 'Schema este salvată'} · {nodes.length}/40 cartonașe · {regions.length}/20 zone. Șabloanele păstrează structura, nu programările sau progresul.</p>
        </aside>
      </div>
    </div>
  </dialog>;
}
