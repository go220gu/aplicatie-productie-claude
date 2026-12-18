"use client";
import React, { Suspense, useState, useEffect, useMemo, useRef } from 'react';
import { WarehouseMaterialRouteSelection, type WarehouseMaterialRequest } from '@/components/WarehouseMaterialNavigation';
import useUnsavedChanges from '@/hooks/useUnsavedChanges';
import Link from 'next/link';
import pb from '@/lib/pocketbase';

type Categorie = { id: string; nume: string };

type Material = {
    id: string;
    nume: string;
    categorie_id: string;
    formate_suportate: string[];
};

type FormatGroup = {
    key: string;
    numeAfisat: string;
    factor: number;
    ids: string[];
    primaryId: string;
};

export default function ConfigurareMateriale() {
    const [materiale, setMateriale] = useState<Material[]>([]);
    const [categorii, setCategorii] = useState<Categorie[]>([]);
    const [formatGroups, setFormatGroups] = useState<FormatGroup[]>([]);
    const [searchMaterial, setSearchMaterial] = useState("");
    const [categoriiDeschise, setCategoriiDeschise] = useState<Record<string, boolean>>({});
    const [selectedMaterialId, setSelectedMaterialId] = useState<string | null>(null);
    const [selectedFormats, setSelectedFormats] = useState<string[]>([]);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [linkedMaterial, setLinkedMaterial] = useState<WarehouseMaterialRequest>(null);
    const appliedLink = useRef('');
    const originalFormats = materiale.find(material => material.id === selectedMaterialId)?.formate_suportate || [];
    useUnsavedChanges(saving || JSON.stringify([...selectedFormats].sort()) !== JSON.stringify([...originalFormats].sort()));

    useEffect(() => {
        if (!linkedMaterial || appliedLink.current === linkedMaterial.id) return;
        const material = materiale.find(item => item.id === linkedMaterial.id);
        if (!material) return;
        let cancelled = false;
        queueMicrotask(() => {
            if (cancelled) return;
            appliedLink.current = linkedMaterial.id;
            setSelectedMaterialId(material.id); setSelectedFormats(material.formate_suportate);
            setCategoriiDeschise(previous => ({ ...previous, [material.categorie_id || '__fara__']: true }));
        });
        return () => { cancelled = true; };
    }, [linkedMaterial, materiale]);

    useEffect(() => {
        loadData();
    }, []);

    const term = searchMaterial.trim().toLowerCase();
    const materialeFiltrate = useMemo(() => {
        if (!term) return materiale;
        return materiale.filter(m => m.nume.toLowerCase().includes(term));
    }, [materiale, term]);

    const materialePeCategorii = useMemo(() => {
        const byCat: Record<string, Material[]> = {};
        materialeFiltrate.forEach(m => {
            const cid = m.categorie_id || '__fara__';
            if (!byCat[cid]) byCat[cid] = [];
            byCat[cid].push(m);
        });
        Object.keys(byCat).forEach(cid => byCat[cid].sort((a, b) => a.nume.localeCompare(b.nume)));
        const catIds = [...new Set(materialeFiltrate.map(m => m.categorie_id || '__fara__'))];
        const catOrder = categorii.slice().sort((a, b) => a.nume.localeCompare(b.nume));
        const result: { categorieId: string; numeCategorie: string; materiale: Material[] }[] = [];
        const faraId = '__fara__';
        for (const c of catOrder) {
            if (!byCat[c.id]?.length) continue;
            result.push({ categorieId: c.id, numeCategorie: c.nume, materiale: byCat[c.id] });
        }
        if (byCat[faraId]?.length) result.push({ categorieId: faraId, numeCategorie: 'Fără categorie', materiale: byCat[faraId] });
        return result;
    }, [materialeFiltrate, categorii]);

    async function loadData() {
        setLoading(true);
        try {
            const [resFormate, resMateriale, resCategorii] = await Promise.all([
                pb.collection('formate').getFullList({ sort: 'nume' }),
                pb.collection('materiale').getFullList({ sort: 'nume' }),
                pb.collection('categorii_materiale').getFullList({ sort: 'nume' }),
            ]);

            const groupsMap = new Map<string, FormatGroup>();
            (resFormate as any[]).forEach((f: any) => {
                const factor = f.factor_conversie || 1;
                const uniqueKey = `${(f.nume || '').trim().toLowerCase()}-${factor}`;
                if (!groupsMap.has(uniqueKey)) {
                    groupsMap.set(uniqueKey, { key: uniqueKey, numeAfisat: f.nume, factor, ids: [f.id], primaryId: f.id });
                } else {
                    groupsMap.get(uniqueKey)!.ids.push(f.id);
                }
            });
            const uniqueGroups = Array.from(groupsMap.values()).sort((a, b) => a.numeAfisat.localeCompare(b.numeAfisat));
            setFormatGroups(uniqueGroups);

            setMateriale((resMateriale as any[]).map((m: any) => ({
                id: m.id,
                nume: m.nume,
                categorie_id: m.categorie_id || '',
                formate_suportate: m.formate_suportate || [],
            })));
            setCategorii((resCategorii as any[]).map((c: any) => ({ id: c.id, nume: c.nume })));
        } catch (e) {
            console.error("Eroare incarcare:", e);
            alert("Nu am putut incarca datele.");
        } finally {
            setLoading(false);
        }
    }

    const handleSelectMaterial = (mat: Material) => {
        setSelectedMaterialId(mat.id);
        setSelectedFormats(mat.formate_suportate);
    };

    // LOGICA NOUA DE BIFAT/DEBIFAT
    const toggleFormatGroup = (group: FormatGroup) => {
        setSelectedFormats(prevSelected => {
            // Verificam daca Oricare din ID-urile grupului este deja selectat
            const isSelected = group.ids.some(id => prevSelected.includes(id));

            if (isSelected) {
                // Daca era selectat, SCOATEM TOATE ID-urile din acest grup (curatenie)
                return prevSelected.filter(id => !group.ids.includes(id));
            } else {
                // Daca nu era, ADAUGAM DOAR ID-ul PRINCIPAL
                return [...prevSelected, group.primaryId];
            }
        });
    };

    const handleSave = async () => {
        if (!selectedMaterialId) return;
        setSaving(true);
        try {
            await pb.collection('materiale').update(selectedMaterialId, {
                formate_suportate: selectedFormats
            });
            
            // Actualizam local
            const updatedMateriale = materiale.map(m => 
                m.id === selectedMaterialId ? { ...m, formate_suportate: selectedFormats } : m
            );
            setMateriale(updatedMateriale);
            
            alert("Salvat cu succes!");
        } catch (e) {
            console.error(e);
            alert("Eroare la salvare.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="flex min-h-screen bg-slate-50">
            <Suspense fallback={null}><WarehouseMaterialRouteSelection onRequest={setLinkedMaterial} /></Suspense>
            <main className="ml-0 p-8 w-full flex flex-col h-screen"> 
                
                <div className="mb-6 flex justify-between items-center">
                    <div>
                        <h1 className="text-2xl font-bold text-slate-800">⚙️ Configurare Formate</h1>
                        <p className="text-sm text-slate-500">
                            Afișăm formatele unice. Duplicatele sunt grupate automat.
                        </p>
                    </div>
                    <div className="flex gap-4">
                        <Link href="/magazie" className="text-blue-600 hover:underline">← Magazie</Link>
                        <Link href="/comenzi" className="text-slate-500 hover:underline">Comenzi</Link>
                    </div>
                </div>

                <div className="flex flex-1 gap-6 overflow-hidden border-t border-slate-200 pt-4">
                    
                    {/* ZONA STANGA: LISTA MATERIALE (pe categorii + căutare) */}
                    <div className="w-1/3 bg-white border border-slate-200 rounded-lg flex flex-col shadow-sm min-w-0">
                        <div className="p-3 bg-slate-100 border-b font-bold text-slate-700">
                            1. Alege Materialul
                        </div>
                        <div className="p-2 border-b border-slate-200">
                            <input
                                type="text"
                                placeholder="Caută material..."
                                value={searchMaterial}
                                onChange={e => setSearchMaterial(e.target.value)}
                                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none"
                            />
                        </div>
                        <div className="overflow-y-auto flex-1 p-2">
                            {loading && <div className="p-4">Se încarcă...</div>}
                            {!loading && materialePeCategorii.length === 0 && (
                                <div className="p-4 text-slate-500 text-sm">{searchMaterial.trim() ? 'Niciun material găsit.' : 'Niciun material.'}</div>
                            )}
                            {!loading && materialePeCategorii.map(({ categorieId, numeCategorie, materiale: mats }) => {
                                    const isOpen = categoriiDeschise[categorieId];
                                    return (
                                <div key={categorieId} className="mb-2">
                                    <button
                                        type="button"
                                        onClick={() => setCategoriiDeschise(prev => ({ ...prev, [categorieId]: !prev[categorieId] }))}
                                        className="w-full text-left text-xs font-bold text-slate-500 uppercase tracking-wider px-2 py-1.5 border-b border-slate-100 hover:bg-slate-50 rounded-t flex justify-between items-center"
                                    >
                                        <span>{numeCategorie}</span>
                                        <span className="text-slate-400">{isOpen ? '▼' : '▶'}</span>
                                    </button>
                                    {isOpen && (
                                    <div className="space-y-0.5 mt-1">
                                        {mats.map(mat => (
                                            <div
                                                key={mat.id}
                                                onClick={() => handleSelectMaterial(mat)}
                                                className={`p-3 rounded cursor-pointer transition flex justify-between items-center ${
                                                    selectedMaterialId === mat.id
                                                        ? 'bg-blue-600 text-white shadow-md'
                                                        : 'hover:bg-slate-100 text-slate-700'
                                                }`}
                                            >
                                                <span className="font-bold truncate">{mat.nume}</span>
                                                {selectedMaterialId === mat.id && (
                                                    <span className="text-xs bg-white/20 px-2 rounded shrink-0">Selectat</span>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                    )}
                                </div>
                            ); })}
                        </div>
                    </div>

                    {/* ZONA DREAPTA: LISTA FORMATE GRUPATE */}
                    <div className="w-2/3 bg-white border border-slate-200 rounded-lg flex flex-col shadow-sm relative">
                        <div className="p-3 bg-slate-100 border-b font-bold text-slate-700 flex justify-between items-center h-14">
                            <span>2. Bifează Formatele (Unice)</span>
                            {selectedMaterialId && <Link href={`/magazie?material=${encodeURIComponent(selectedMaterialId)}&section=formats`} className="rounded border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700">Fișa materialului</Link>}
                            {selectedMaterialId && (
                                <button 
                                    onClick={handleSave}
                                    disabled={saving}
                                    className="bg-green-600 hover:bg-green-700 text-white px-6 py-1 rounded text-sm font-bold shadow transition"
                                >
                                    {saving ? 'Se salvează...' : '💾 Salvează Modificări'}
                                </button>
                            )}
                        </div>

                        <div className="overflow-y-auto flex-1 p-4">
                            {!selectedMaterialId ? (
                                <div className="h-full flex items-center justify-center text-slate-400">
                                    ← Selectează un material din stânga
                                </div>
                            ) : (
                                <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
                                    {formatGroups.map(group => {
                                        // Verificam daca Oricare din ID-urile duplicatelor este selectat
                                        const isChecked = group.ids.some(id => selectedFormats.includes(id));
                                        
                                        return (
                                            <div 
                                                key={group.key}
                                                onClick={() => toggleFormatGroup(group)}
                                                className={`border rounded p-3 cursor-pointer transition select-none flex items-center gap-3 ${
                                                    isChecked 
                                                    ? 'border-green-500 bg-green-50 ring-1 ring-green-500' 
                                                    : 'border-slate-200 hover:border-slate-400'
                                                }`}
                                            >
                                                <input 
                                                    type="checkbox" 
                                                    checked={isChecked}
                                                    onChange={() => {}} 
                                                    className="w-5 h-5 text-green-600 rounded pointer-events-none"
                                                />
                                                <div>
                                                    <div className={`font-bold text-sm ${isChecked ? 'text-green-800' : 'text-slate-700'}`}>
                                                        {group.numeAfisat}
                                                    </div>
                                                    <div className="flex gap-2 text-xs text-slate-500">
                                                        <span>Factor: {group.factor}</span>
                                                        {group.ids.length > 1 && (
                                                            <span className="text-orange-400" title="Acest format apare de mai multe ori în baza de date">
                                                                (Grupate: {group.ids.length})
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>

                </div>
            </main>
        </div>
    );
}
