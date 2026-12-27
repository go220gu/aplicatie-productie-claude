"use client";
import { Pencil, Trash2 } from 'lucide-react';
import React, { useState, useEffect } from 'react';
import pb from '@/lib/pocketbase';
import Sidebar from "@/components/Sidebar";
import PazaSetare from '@/components/PazaSetare';
import SmartTagInput from "@/components/SmartTagInput";
import { useLanguage } from "@/context/LanguageContext";

type ProductionPreset = { id: string; nume: string; tags_utilaje?: string[]; tags_persoane?: string[] };

function ConfiguratorWorkflow() {
    const { t } = useLanguage();
    const [presets, setPresets] = useState<ProductionPreset[]>([]);
    const [isEditing, setIsEditing] = useState(false);
    const [editId, setEditId] = useState<string | null>(null);

    // Form State
    const [nume, setNume] = useState("");
    const [tagsUtilaje, setTagsUtilaje] = useState<string[]>([]);
    const [tagsPersoane, setTagsPersoane] = useState<string[]>([]);

    const loadPresets = () => {
        pb.collection('configuratii_productie').getFullList<ProductionPreset>({ sort: 'nume' })
            .then(setPresets).catch(console.error);
    };

    useEffect(() => {
        loadPresets();
    }, []);

    const handleEdit = (p: ProductionPreset) => {
        setEditId(p.id);
        setNume(p.nume);
        setTagsUtilaje(p.tags_utilaje || []);
        setTagsPersoane(p.tags_persoane || []);
        setIsEditing(true);
    };

    const handleNew = () => {
        setEditId(null);
        setNume("");
        setTagsUtilaje([]);
        setTagsPersoane([]);
        setIsEditing(true);
    };

    const handleSave = async () => {
        if (!nume.trim()) return alert(t('admin_tag_name_required'));
        const data = { nume, tags_utilaje: tagsUtilaje, tags_persoane: tagsPersoane };
        try {
            if (editId) {
                await pb.collection('configuratii_productie').update(editId, data);
            } else {
                await pb.collection('configuratii_productie').create(data);
            }
            setIsEditing(false);
            loadPresets();
        } catch (e) { alert(t('save_error')); console.error(e); }
    };

    const handleDelete = async (id: string) => {
        if (!confirm(t('preset_delete_confirm'))) return;
        await pb.collection('configuratii_productie').delete(id);
        loadPresets();
    };

    return (
        <div className="flex min-h-screen bg-slate-50">
            <Sidebar />
            <main className="w-full md:ml-64 p-4 md:p-8 transition-all duration-300 pt-16 md:pt-8">
                <div className="flex justify-between items-center mb-6">
                    <h1 className="text-2xl font-bold text-slate-800">{t('admin_presets_title')}</h1>
                    {!isEditing && <button onClick={handleNew} className="bg-blue-600 text-white px-4 py-2 rounded shadow hover:bg-blue-700 font-bold">+ {t('preset_new_config')}</button>}
                </div>

                {isEditing ? (
                    <div className="bg-white p-6 rounded-lg shadow border max-w-2xl mx-auto">
                        <div className="mb-4">
                            <label className="block text-sm font-bold text-slate-700 mb-1">{t('preset_name_config')}</label>
                            <input type="text" className="w-full border p-2 rounded" placeholder={t('preset_placeholder_name')} value={nume} onChange={e => setNume(e.target.value)} />
                        </div>
                        
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                            <div>
                                <label className="block text-xs font-bold text-slate-400 uppercase mb-2">{t('preset_machines_processes')}</label>
                                <SmartTagInput category="utilaj" value={tagsUtilaje} onChange={setTagsUtilaje} placeholder={t('preset_add_machines')} />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-400 uppercase mb-2">{t('preset_people_included')}</label>
                                <SmartTagInput category="persoana" value={tagsPersoane} onChange={setTagsPersoane} placeholder={t('preset_add_people')} />
                            </div>
                        </div>

                        <div className="flex justify-end gap-3 pt-4 border-t">
                            <button onClick={() => setIsEditing(false)} className="px-4 py-2 text-slate-500 hover:bg-slate-100 rounded">{t('cancel')}</button>
                            <button onClick={handleSave} className="bg-blue-600 text-white px-6 py-2 rounded shadow font-bold hover:bg-blue-700">{t('save')}</button>
                        </div>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {presets.map(p => (
                            <div key={p.id} className="bg-white p-4 rounded-lg shadow-sm border border-slate-200 hover:shadow-md transition group relative">
                                <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition flex gap-2">
                                    <button onClick={() => handleEdit(p)} className="p-1 text-blue-500 bg-blue-50 rounded"><Pencil size={16} aria-hidden="true"/></button>
                                    <button onClick={() => handleDelete(p.id)} className="p-1 text-red-500 bg-red-50 rounded"><Trash2 size={16} aria-hidden="true"/></button>
                                </div>
                                <h3 className="font-bold text-lg text-slate-800 mb-2">{p.nume}</h3>
                                <div className="flex flex-wrap gap-1 mb-2">
                                    {(p.tags_utilaje || []).map((t:string) => <span key={t} className="text-[10px] bg-slate-100 border px-1 rounded text-slate-600">{t}</span>)}
                                </div>
                                <div className="flex flex-wrap gap-1">
                                    {(p.tags_persoane || []).map((t:string) => <span key={t} className="text-[10px] bg-indigo-50 border border-indigo-100 px-1 rounded text-indigo-600">{t}</span>)}
                                </div>
                            </div>
                        ))}
                        {presets.length === 0 && <div className="col-span-full text-center text-slate-400 py-10">{t('preset_no_config')}</div>}
                    </div>
                )}
            </main>
        </div>
    );
}

export default function Pagina() { return <PazaSetare id="workflows"><ConfiguratorWorkflow/></PazaSetare>; }
