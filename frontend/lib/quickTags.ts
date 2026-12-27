import type { OrderTag } from './orderListModel';

export type QuickTagKind = 'utilaj' | 'persoana';
export const defaultTagKind: QuickTagKind = 'utilaj';
export const tagField = (kind: QuickTagKind) => kind === 'utilaj' ? 'tags_utilaje' : 'tags_persoane';
type Tag = Pick<OrderTag, 'nume' | 'tip' | 'category'> & { activ?: boolean };
const normalized = (name: string) => name.trim().toLocaleLowerCase('ro');
const matches = (tag: Tag, kind: QuickTagKind) => tag.activ !== false && (tag.tip || tag.category) === kind;

export function quickTagOptions(tags: Tag[], kind: QuickTagKind, input: string, assigned: string[]) {
    const query = normalized(input);
    const used = new Set(assigned.map(normalized));
    const suggestions: string[] = [];
    let exact: string | undefined;
    let known = false;
    for (const tag of tags) {
        const name = tag.nume?.trim();
        if (!name) continue;
        const key = normalized(name);
        if (key === query) known = true;
        if (!matches(tag, kind)) continue;
        if (key === query) exact = name;
        if (query && key.includes(query) && !used.has(key) && suggestions.length < 5) {
            suggestions.push(name);
            used.add(key);
        }
    }
    const duplicate = assigned.some(name => normalized(name) === query);
    return { suggestions, duplicate, value: duplicate ? '' : exact ?? (known ? '' : input.trim()) };
}
