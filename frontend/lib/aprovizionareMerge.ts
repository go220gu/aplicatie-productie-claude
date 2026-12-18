import type { AprovRow } from '@/app/comenzi/[id]/estimari/TabAprovizionare';

const canonical = (value: unknown): unknown => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object'
  ? Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, canonical(v)])) : value;
export const procurementListSignature = (value: unknown) => JSON.stringify(canonical(value));
const same = (a: unknown, b: unknown) => procurementListSignature(a) === procurementListSignature(b);
export type ProcurementConflict = { key: string; rowId: string; name: string; field: string; base: unknown; local: unknown; remote: unknown };
export type ProcurementConflictData = { base: AprovRow[]; local: AprovRow[]; remote: AprovRow[] };
export function mergeProcurementRows(base: AprovRow[], local: AprovRow[], remote: AprovRow[], choices: Record<string, 'local' | 'remote'> = {}) {
  const conflicts: ProcurementConflict[] = [], rows: AprovRow[] = [];
  const maps = [base, local, remote].map(list => new Map(list.map(row => [row.id, row])));
  const ids = [...new Set([...remote, ...local, ...base].map(row => row.id))];
  for (const id of ids) {
    const [before, mine, theirs] = maps.map(map => map.get(id));
    const name = mine?.nume || theirs?.nume || before?.nume || 'Material';
    const choose = (field: string, a: unknown, b: unknown, c: unknown) => {
      const key = JSON.stringify([id, field]);
      conflicts.push({ key, rowId: id, name, field, base: a, local: b, remote: c });
      return choices[key] === 'remote' ? c : b;
    };
    if (same(mine, theirs)) { if (mine) rows.push(structuredClone(mine)); continue; }
    if (same(before, mine)) { if (theirs) rows.push(structuredClone(theirs)); continue; }
    if (same(before, theirs)) { if (mine) rows.push(structuredClone(mine)); continue; }
    if (!mine || !theirs) {
      const selected = choose('__row__', before, mine, theirs) as AprovRow | undefined;
      if (selected) rows.push(structuredClone(selected));
      continue;
    }
    const merged: Record<string, unknown> = Object.assign(Object.create(null), { id });
    for (const field of new Set([...Object.keys(before || {}), ...Object.keys(mine), ...Object.keys(theirs)])) {
      if (field === 'id') continue;
      const [a, b, c] = [before, mine, theirs].map(row => (row as unknown as Record<string, unknown> | undefined)?.[field]);
      const value = same(b, c) ? b : same(a, b) ? c : same(a, c) ? b : choose(field, a, b, c);
      if (value !== undefined) merged[field] = structuredClone(value);
    }
    rows.push(merged as AprovRow);
  }
  return { rows, conflicts, unresolved: conflicts.filter(conflict => !choices[conflict.key]).length };
}
