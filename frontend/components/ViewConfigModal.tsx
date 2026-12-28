"use client";
import type { OrderListView, OrderViewRules } from '@/lib/orderArchive';
import type { OrderOption, OrderTag, SalesAgent } from '@/lib/orderListModel';
import React, {useState} from 'react';
import { X, Filter, Save, CalendarRange } from 'lucide-react';
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import { FILTRE_CERERE } from '@/lib/comercial';
import { normalizeRules } from '@/lib/viewHelpers';
import { useLanguage } from "@/context/LanguageContext";

export default function ViewConfigModal({ 
    editingView, 
    setEditingView, 
    onClose, 
    onSave, 
    onDelete, 
    statusesList, 
    prioritiesList, 
    agentiList, 
    globalTags 
}: {
    editingView: OrderListView | null;
    setEditingView: (view: OrderListView) => void;
    onClose: () => void;
    onSave: () => void;
    onDelete?: () => void;
    statusesList: OrderOption[];
    prioritiesList: OrderOption[];
    agentiList: SalesAgent[];
    globalTags: OrderTag[];
}) {
    const { t } = useLanguage();
    const [tagSearch,setTagSearch]=useState('');
    if (!editingView) return null;

    const rules = normalizeRules(editingView.rules);
    const statusOptions=[{id:'survey-status',slug:'releveu',nume:'Relevee'},{id:'cerere',slug:'cerere',nume:'Toate cererile deschise'},...FILTRE_CERERE,...statusesList.filter((s:{slug:string})=>s.slug!=='releveu')];
    const tags=globalTags.filter((tag:{nume:string})=>tag.nume.toLocaleLowerCase().includes(tagSearch.trim().toLocaleLowerCase()));

    const updateRules = <K extends keyof OrderViewRules,>(field: K, value: OrderViewRules[K]) => {
        setEditingView({ ...editingView, rules: { ...rules, [field]: value } });
    };

    return (
        <div className="fixed inset-0 bg-black/50 z-[9999] flex items-center justify-center p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[90vh]">
                <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                    <h3 className="font-bold text-lg text-slate-800 flex items-center gap-2">
                        <Filter size={20} /> {t('config_view_tab')} {editingView.static ? t('config_view_view') : t('config_tab')}
                    </h3>
                    <button onClick={onClose} className="text-slate-400 hover:text-red-500">
                        <X size={20} />
                    </button>
                </div>

                <div className="p-6 overflow-y-auto space-y-6">
                    <div>
                        <label className="block text-xs font-bold text-slate-400 uppercase mb-1">{t('name')}</label>
                        <input 
                            type="text" 
                            className="w-full border p-2 rounded focus:border-blue-500 outline-none font-bold" 
                            value={editingView.name} 
                            onChange={e => setEditingView({...editingView, name: e.target.value})} 
                            placeholder={t('placeholder_view_name')} 
                        />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div className="bg-slate-50 p-3 rounded border border-slate-100">
                            <label className="block text-xs font-bold text-slate-500 uppercase mb-2">{t('statusuri_label')}</label>
                            <p className="mb-2 text-[11px] text-slate-500">Fără bife: toate statusurile. Cu bife: doar cele selectate.</p>
                            <div className="max-h-48 overflow-y-auto space-y-1">
                                {statusOptions.map((s) => (
                                    <label key={s.id} className="flex items-center gap-2 text-sm cursor-pointer hover:bg-white p-1 rounded">
                                        <input 
                                            type="checkbox" 
                                            checked={rules.status_is.includes(s.slug)} 
                                            onChange={e => {
                                                const list = rules.status_is;
                                                const newList = e.target.checked ? [...list, s.slug] : list.filter((x:string) => x !== s.slug);
                                                updateRules('status_is', newList);
                                            }} 
                                            className="accent-blue-600" 
                                        />
                                        {s.nume}
                                    </label>
                                ))}
                            </div>
                        </div>

                        <div className="bg-slate-50 p-3 rounded border border-slate-100">
                            <label className="block text-xs font-bold text-slate-500 uppercase mb-2">{t('prioritati_label')}</label>
                            <div className="space-y-1">
                                {prioritiesList.map((p) => (
                                    <label key={p.id} className="flex items-center gap-2 text-sm cursor-pointer hover:bg-white p-1 rounded">
                                        <input 
                                            type="checkbox" 
                                            checked={rules.priority_is.includes(p.slug)} 
                                            onChange={e => {
                                                const list = rules.priority_is;
                                                const newList = e.target.checked ? [...list, p.slug] : list.filter((x:string) => x !== p.slug);
                                                updateRules('priority_is', newList);
                                            }} 
                                            className="accent-blue-600" 
                                        />
                                        {p.nume}
                                    </label>
                                ))}
                            </div>
                        </div>

                        <div className="bg-slate-50 p-3 rounded border border-slate-100">
                            <label className="block text-xs font-bold text-slate-500 uppercase mb-2">{t('agenti_label')}</label>
                            <div className="max-h-48 overflow-y-auto space-y-1">
                                {agentiList.map((a) => (
                                    <label key={a.id} className="flex items-center gap-2 text-sm cursor-pointer hover:bg-white p-1 rounded">
                                        <input 
                                            type="checkbox" 
                                            checked={rules.agent_is.includes(a.id)} 
                                            onChange={e => {
                                                const list = rules.agent_is;
                                                const newList = e.target.checked ? [...list, a.id] : list.filter((x:string) => x !== a.id);
                                                updateRules('agent_is', newList);
                                            }} 
                                            className="accent-blue-600" 
                                        />
                                        {a.nume}
                                    </label>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* ALTE FILTRE */}
                    <div className="space-y-4">
                        <div>
                            <label className="block text-xs font-bold text-slate-400 uppercase mb-1">{t('logistics')}</label>
                            <div className="flex flex-wrap gap-2 border p-2 rounded min-h-[40px] bg-white">
                                {['montaj', 'curier', 'livrare', 'ridicare'].map(l => (
                                    <button key={l} onClick={() => { 
                                        const list = rules.logistics_is || []; 
                                        const newList = list.includes(l) ? list.filter((x:string) => x !== l) : [...list, l]; 
                                        updateRules('logistics_is', newList);
                                    }} className={`text-xs px-2 py-1 rounded border transition uppercase font-bold ${rules.logistics_is?.includes(l) ? 'bg-indigo-600 text-white border-indigo-600 shadow' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}>{l}</button>
                                ))}
                            </div>
                        </div>
                        <div>
                            <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><label className="block text-xs font-bold text-slate-400 uppercase">{t('etichete_label')} · {rules.tags_has.length} selectate</label><input type="search" aria-label="Caută etichete" placeholder="Caută etichete…" value={tagSearch} onChange={event=>setTagSearch(event.target.value)} className="w-full rounded border px-2 py-1.5 text-xs sm:w-56"/></div>
                            <div className="flex max-h-52 flex-wrap content-start gap-1.5 overflow-y-auto rounded border bg-white p-2">
                                {tags.map((t) => (
                                    <button key={t.id} onClick={() => { 
                                        const list = rules.tags_has || []; 
                                        const newList = list.includes(t.nume) ? list.filter((x:string) => x !== t.nume) : [...list, t.nume]; 
                                        updateRules('tags_has', newList);
                                    }} type="button" aria-pressed={rules.tags_has?.includes(t.nume)} className={`text-xs px-2 py-1 rounded border transition ${rules.tags_has?.includes(t.nume) ? 'bg-indigo-600 text-white border-indigo-600 shadow' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}>{t.nume}</button>
                                ))}
                                {!tags.length&&<p className="p-2 text-xs text-slate-400">Nu există etichete potrivite.</p>}
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-slate-100">
                        <div>
                            <label className="block text-xs font-bold text-slate-400 uppercase mb-1">{t('deadline_type_label')}</label>
                            <div className="flex gap-2">{['fix', 'tbd', 'estimat'].map(dt => (<label key={dt} className="flex items-center gap-1 text-xs cursor-pointer bg-slate-50 px-2 py-1 rounded border hover:bg-white"><input type="checkbox" checked={rules.deadline_type_is?.includes(dt)} onChange={e => { const list = rules.deadline_type_is || []; const newList = e.target.checked ? [...list, dt] : list.filter((x:string) => x !== dt); updateRules('deadline_type_is', newList); }} className="accent-blue-600"/><span className="uppercase">{dt}</span></label>))}</div>
                        </div>
                        <div><label className="block text-xs font-bold text-slate-400 uppercase mb-1">{t('is_scheduled')}</label><select className="border p-1 rounded text-sm w-full bg-white" value={rules.scheduled_is || ''} onChange={e => updateRules('scheduled_is', e.target.value)}><option value="">{t('does_not_matter')}</option><option value="yes">{t('yes_in_production')}</option><option value="no">{t('no_list_only')}</option></select></div>
                    </div>

                    <div className="flex gap-4 flex-wrap pt-4 border-t border-slate-100">
                        <label className="flex items-center gap-2 cursor-pointer bg-slate-100 px-3 py-2 rounded text-sm font-bold text-slate-700 hover:bg-slate-200"><input type="checkbox" checked={rules.only_mine} onChange={e => updateRules('only_mine', e.target.checked)} className="w-4 h-4 accent-blue-600"/>{t('only_mine')}</label>
                        <select className="border p-2 rounded text-sm bg-white" value={rules.type_is} onChange={e => updateRules('type_is', e.target.value)}><option value="">{t('any_type')}</option><option value="ferma">{t('only_farms')}</option><option value="cotatie">{t('only_quotes')}</option></select>
                        <div className="flex flex-col gap-1 border-l pl-4 border-slate-200">
                            <label className="block text-xs font-bold text-slate-400 uppercase mb-1 flex items-center gap-1"><CalendarRange size={12}/> {t('filter_by_date')}</label>
                            <select className="border p-2 rounded text-sm bg-white min-w-[150px]" value={rules.date_mode} onChange={e => updateRules('date_mode', e.target.value)}><option value="">{t('anytime')}</option><option value="today">{t('deadline_today')}</option><option value="week">{t('week_in_progress')}</option><option value="month">{t('month_in_progress')}</option><option value="interval">{t('interval_custom')}</option><option value="late">{t('late')}</option></select>
                            {rules.date_mode === 'interval' && (<div className="flex gap-2 items-center bg-slate-50 p-1 rounded border mt-1"><DatePicker selected={rules.custom_interval?.start ? new Date(rules.custom_interval.start) : null} onChange={(d: Date | null) => updateRules('custom_interval', { ...rules.custom_interval, start: d })} className="w-20 text-xs border p-1 rounded text-center outline-none" placeholderText={t('start_label')} dateFormat="dd/MM/yyyy" /><span className="text-slate-400">-</span><DatePicker selected={rules.custom_interval?.end ? new Date(rules.custom_interval.end) : null} onChange={(d: Date | null) => updateRules('custom_interval', { ...rules.custom_interval, end: d })} className="w-20 text-xs border p-1 rounded text-center outline-none" placeholderText={t('end_label')} dateFormat="dd/MM/yyyy" /></div>)}
                        </div>
                    </div>
                </div>

                <div className="p-4 border-t border-slate-100 flex justify-between bg-slate-50">
                    {!editingView.static && onDelete && (
                        <button onClick={onDelete} className="text-red-500 hover:bg-red-50 px-4 py-2 rounded text-sm font-bold">{t('delete')}</button>
                    )}
                    <div className="flex gap-2 ml-auto">
                        <button onClick={onClose} className="px-4 py-2 text-slate-500 hover:bg-slate-200 rounded text-sm font-bold">{t('cancel')}</button>
                        <button onClick={onSave} className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded shadow text-sm font-bold flex items-center gap-2">
                            <Save size={16} /> {t('save')}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
