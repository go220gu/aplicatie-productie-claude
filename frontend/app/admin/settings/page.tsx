"use client";
import PreviewImage from 'next/image';
import React, { useState, useEffect } from 'react';
import pb from '@/lib/pocketbase';
import ServerPathBrowseButton from "@/components/ServerPathBrowseButton";
import Sidebar from "@/components/Sidebar";
import { useLanguage } from "@/context/LanguageContext";
import { configuredServerRoot, DEFAULT_PRINT_RECENT_DAYS, printBrowseRecentDays, withPrintServerRoot } from "@/lib/serverPaths";

export default function AdminSettingsPage() {
    const { t } = useLanguage();
    const [loading, setLoading] = useState(false);
    const [settingsId, setSettingsId] = useState<string | null>(null);
    const [nasPath, setNasPath] = useState('');
    const [nasPrintPath, setNasPrintPath] = useState('');
    const [printRecentDays, setPrintRecentDays] = useState(DEFAULT_PRINT_RECENT_DAYS);
    const [logoFile, setLogoFile] = useState<File | null>(null);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);

    useEffect(() => {
        async function load() {
            try {
                const res = await pb.collection('app_settings').getList(1, 1);
                if (res.items.length > 0) {
                    const item = res.items[0];
                    setSettingsId(item.id);
                    setNasPath(item.nas_path || '');
                    setNasPrintPath(configuredServerRoot(item, "print"));
                    setPrintRecentDays(printBrowseRecentDays(item));
                    if (item.logo) {
                        setPreviewUrl(pb.files.getUrl(item, item.logo));
                    }
                }
            } catch {}
        }
        load();
    }, []);

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            // Pentru upload fisiere trebuie folosit FormData
            const formData = new FormData();
            formData.append('nas_path', nasPath);
            const current = settingsId ? await pb.collection('app_settings').getOne(settingsId, { fields: 'comenzi_defaults' }) : null;
            formData.append('comenzi_defaults', JSON.stringify(withPrintServerRoot(current?.comenzi_defaults, nasPrintPath, printRecentDays)));
            
            if (logoFile) {
                formData.append('logo', logoFile);
            }

            if (settingsId) {
                await pb.collection('app_settings').update(settingsId, formData);
            } else {
                await pb.collection('app_settings').create(formData);
            }
            alert("✅ " + t('admin_settings_saved'));
            window.location.reload(); 
        } catch (err) {
            alert(t('error_prefix') + ": " + (err instanceof Error ? err.message : String(err)));
        } finally { setLoading(false); }
    };

    return (
        <div className="flex min-h-screen bg-slate-50">
            <Sidebar />
            <main className="w-full md:ml-64 p-8">
                <h1 className="text-2xl font-bold text-slate-800 mb-6">⚙️ {t('admin_settings_title')}</h1>
                
                <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 max-w-2xl">
                    <form onSubmit={handleSave} className="space-y-6">
                        
                        <div>
                            <label className="block text-xs font-bold text-slate-400 uppercase mb-2">{t('admin_logo_label')}</label>
                            <div className="flex items-center gap-4">
                                {previewUrl && (
                                    <div className="p-2 border rounded bg-slate-50">
                                        <PreviewImage unoptimized width={1024} height={768} src={previewUrl} alt="Logo" className="h-16 w-auto object-contain" />
                                    </div>
                                )}
                                <input 
                                    type="file" 
                                    accept="image/*"
                                    onChange={e => {
                                        const file = e.target.files?.[0];
                                        if(file) {
                                            setLogoFile(file);
                                            setPreviewUrl(URL.createObjectURL(file));
                                        }
                                    }}
                                    className="block w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                                />
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-400 uppercase mb-2">Folder de bază — tăiere și prelucrare</label>
                            <div className="calendar-task-form flex gap-2">
                            <input 
                                type="text" 
                                className="min-w-0 flex-1 border p-3 rounded-lg font-mono text-sm bg-slate-50 focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                                value={nasPath}
                                placeholder="\\192.168.0.41\Fileserv\!!!Test Aplicatie\"
                                onChange={e => setNasPath(e.target.value)}
                            />
                            <ServerPathBrowseButton value={nasPath} onSelect={setNasPath} disabled={loading} directoriesOnly configureRoot label="Configurează folderul de bază pentru Browse" />
                            </div>
                            <p className="text-[10px] text-slate-400 mt-2">
                                * {t('admin_nas_hint')}
                            </p>
                            <p className="mt-2 text-xs text-slate-500">Configurează Browse pentru a alege sau schimba folderul de bază folosit peste tot în aplicație pe acest calculator. Accesul la folder se confirmă separat în fiecare browser. Salvează setările pentru a publica adresa NAS implicită pentru ceilalți utilizatori.</p>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-400 uppercase mb-2">Folder de bază — print</label>
                            <div className="calendar-task-form flex gap-2">
                                <input aria-label="Folder de bază pentru print" type="text" value={nasPrintPath} onChange={(event) => setNasPrintPath(event.target.value)} placeholder="Calea completă către fișierele de print" className="min-w-0 flex-1 border p-3 font-mono text-sm bg-slate-50" />
                                <ServerPathBrowseButton purpose="print" value={nasPrintPath} onSelect={setNasPrintPath} disabled={loading} directoriesOnly configureRoot label="Configurează folderul de bază pentru print" />
                            </div>
                            <p className="mt-2 text-xs text-slate-500">Printul are un folder Browse propriu. Schimbarea lui nu modifică folderul pentru tăiere și prelucrare.</p>
                            <label className="calendar-task-form mt-3 flex items-center gap-2 text-sm">Afișează implicit ultimele <input type="number" min={0} max={3650} required value={printRecentDays} onChange={(event) => setPrintRecentDays(Number(event.target.value))} className="w-20 border p-2" /> zile</label>
                            <p className="mt-1 text-xs text-slate-500">Implicit: 3 zile; 0 = toate. Printul folosește indexul memorat, fără scanare automată. Actualizarea se pornește la cerere din Browse. Data unui folder este data celui mai recent fișier direct din el. Calea finală a comenzii poate fi lipită manual, fără indexare.</p>
                        </div>

                        <button 
                            type="submit" 
                            disabled={loading}
                            className="w-full bg-slate-900 text-white font-bold py-3 rounded-lg hover:bg-slate-800 transition shadow-lg disabled:opacity-50"
                        >
                            {loading ? t('loading') + "..." : t('save')}
                        </button>
                    </form>
                </div>
            </main>
        </div>
    );
}
