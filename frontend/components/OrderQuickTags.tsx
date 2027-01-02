"use client";

import { useRef, useState } from 'react';
import { Building2, UserPlus, Plus } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { defaultTagKind, quickTagOptions, tagField, type QuickTagKind } from '@/lib/quickTags';
import type { ListOrder, OrderTag } from '@/lib/orderListModel';

type Props = {
    order: ListOrder;
    tags: OrderTag[];
    save: (field: ReturnType<typeof tagField>, name: string) => Promise<void>;
};

export default function OrderQuickTags({ order, tags, save }: Props) {
    const { t, locale } = useLanguage();
    const [kind, setKind] = useState<QuickTagKind>(defaultTagKind);
    const [query, setQuery] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(false);
    const input = useRef<HTMLInputElement>(null);
    const field = tagField(kind);
    const { value, suggestions, duplicate } = quickTagOptions(tags, kind, query, order[field] || []);
    const label = (type: QuickTagKind) => t(type === 'utilaj' ? 'tag_type_machine' : 'tag_type_person');
    const english = locale === 'en';

    async function add(name: string) {
        if (!name || busy) return;
        setBusy(true);
        setError(false);
        try {
            await save(field, name);
            setQuery('');
            setKind(defaultTagKind);
            input.current?.focus();
        } catch {
            setError(true);
        } finally {
            setBusy(false);
        }
    }

    return <div className="mb-2 space-y-1.5 text-xs">
        <div className="flex gap-1">
            {(['utilaj', 'persoana'] as const).map(type => {
                const Icon = type === 'utilaj' ? Building2 : UserPlus;
                const active = type === 'utilaj' ? 'border-amber-300 bg-amber-50 text-amber-900' : 'border-indigo-300 bg-indigo-50 text-indigo-800';
                return <button key={type} type="button" disabled={busy} aria-pressed={kind === type}
                    onClick={() => { setKind(type); setError(false); input.current?.focus(); }}
                    className={`flex flex-1 items-center justify-center gap-1 rounded-md border py-1.5 font-semibold ${kind === type ? active : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
                    <Icon size={14} />{label(type)}
                </button>;
            })}
        </div>
        <div className="flex gap-1">
            <input ref={input} className="min-w-0 flex-1 rounded-md border p-1.5" readOnly={busy}
                aria-label={label(kind)} placeholder={label(kind) + '…'} value={query}
                onChange={event => { setQuery(event.target.value); setError(false); }}
                onKeyDown={event => {
                    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                        event.preventDefault();
                        event.stopPropagation();
                        void add(value);
                    }
                }} />
            <button type="button" aria-label={t(kind === 'utilaj' ? 'add_as_machine' : 'add_as_person')}
                disabled={!value || busy} onClick={() => add(value)}
                className="rounded-md bg-indigo-600 px-3 text-white disabled:opacity-40"><Plus size={16}/></button>
        </div>
        {suggestions.length > 0 && <div className="rounded-md border bg-white">
            {suggestions.map(name => <button key={name} type="button" disabled={busy} onClick={() => add(name)}
                className="flex w-full items-center justify-between gap-2 p-1.5 text-left hover:bg-indigo-50">
                <span className="break-all">{name}</span><span className="text-[11px] text-slate-500">{label(kind)}</span>
            </button>)}
        </div>}
        {query.trim() && !value && <p role="status" className="text-slate-600">{duplicate
            ? (english ? 'Already added.' : 'Eticheta este deja adăugată.')
            : (english ? 'Not available for this type.' : 'Eticheta nu este disponibilă pentru acest tip.')}</p>}
        {error && <p role="alert" className="text-red-700">{t('save_error')}</p>}
    </div>;
}
