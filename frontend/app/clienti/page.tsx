"use client";
import { filtruCautare } from '@/lib/cautare';
import GhidPagina from '@/components/GhidPagina';
import { Pencil, Trash2 } from 'lucide-react';
import React, { Suspense, useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import pb from '@/lib/pocketbase';
import Sidebar from "@/components/Sidebar";
import { useLanguage } from "@/context/LanguageContext";

type ClientRecord = {
  id: string; nume: string; cui: string; adresa: string; email: string; telefon: string; persoana_contact: string; agent?: string; cont_bancar?: string; nr_reg_com?: string; expand?: { agent?: { nume: string } };
  info_extra?: Record<string, unknown> | null;
};

export default function ClientiPage() {
  return <Suspense fallback={<div className="p-6 text-sm text-slate-500">Se încarcă clienții…</div>}><ClientiContent /></Suspense>;
}

function ClientiContent() {
  const { t } = useLanguage();
  const params = useSearchParams(), router = useRouter();
  const selectedClient = params.get('client');
  const [loadError, setLoadError] = useState(false);
  const [loading, setLoading] = useState(true);
  const loadVersion = useRef(0);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [currentId, setCurrentId] = useState<string | null>(null);

  const [cauta, setCauta] = useState(''), [cautat, setCautat] = useState(''), [total, setTotal] = useState(0), [agenti, setAgenti] = useState<{ id: string; nume: string; activ?: boolean }[]>([]);
  useEffect(() => { const t = setTimeout(() => setCautat(cauta.trim()), 250); return () => clearTimeout(t); }, [cauta]);
  useEffect(() => { let viu = true; pb.collection('agenti_vanzari').getFullList<{ id: string; nume: string; activ?: boolean }>({ sort: 'nume', requestKey: null }).then(l => { if (viu) setAgenti(l); }).catch(() => { /* lista rămâne goală */ }); return () => { viu = false; }; }, []);

  // Date formular
  const [formData, setFormData] = useState({
    nume: '',
    cui: '',
    adresa: '',
    email: '',
    telefon: '',
    persoana_contact: '', agent: '', cont_bancar: '', nr_reg_com: ''
  });

  // Gestionare campuri extra (JSON)
  // Structura: [{ key: "Pret Banner", value: "10 EUR" }]
  const [extraFields, setExtraFields] = useState<{key: string, value: string}[]>([]);

  const fetchClients = useCallback(async (signal?: AbortSignal) => {
    const version = ++loadVersion.current;
    setLoading(true); setLoadError(false);
    try {
      const res = await pb.collection('clienti').getList<ClientRecord>(1, 100, { sort: 'nume', expand: 'agent', signal, requestKey: null, ...(selectedClient ? { filter: pb.filter('id = {:id}', { id: selectedClient }) } : cautat ? { filter: [...cautat].length < 2 ? filtruCautare(pb, cautat, ['nume']) : filtruCautare(pb, cautat, ['nume', 'cui', 'persoana_contact', 'agent.nume']) } : {}) });
      if (!signal?.aborted && version === loadVersion.current) { setClients(res.items); setTotal(res.totalItems); }
    } catch (e) { if (!signal?.aborted && version === loadVersion.current) { console.error(e); setClients([]); setLoadError(true); } }
    finally { if (!signal?.aborted && version === loadVersion.current) setLoading(false); }
  }, [selectedClient, cautat]);

  useEffect(() => { const controller = new AbortController(); void fetchClients(controller.signal); return () => controller.abort(); }, [fetchClients]);

  const handleOpenCreate = () => {
    setEditMode(false);
    setFormData({ nume: '', cui: '', adresa: '', email: '', telefon: '', persoana_contact: '', agent: '', cont_bancar: '', nr_reg_com: '' });
    setExtraFields([]);
    setShowForm(true);
  };

  const handleOpenEdit = (c: ClientRecord) => {
    setEditMode(true);
    setCurrentId(c.id);
    setFormData({
      nume: c.nume,
      cui: c.cui,
      adresa: c.adresa,
      email: c.email,
      telefon: c.telefon,
      persoana_contact: c.persoana_contact, agent: c.agent || '', cont_bancar: c.cont_bancar || '', nr_reg_com: c.nr_reg_com || ''
    });

    // Parsam JSON-ul din info_extra in array pentru formular
    const extras = c.info_extra ? Object.entries(c.info_extra).map(([k, v]) => ({ key: k, value: String(v) })) : [];
    setExtraFields(extras);
    setShowForm(true);
  };

  // Functii pentru campuri extra
  const addExtraField = () => setExtraFields([...extraFields, { key: '', value: '' }]);
  const removeExtraField = (index: number) => setExtraFields(extraFields.filter((_, i) => i !== index));
  const updateExtraField = (index: number, field: 'key' | 'value', newVal: string) => {
    const newFields = [...extraFields];
    newFields[index][field] = newVal;
    setExtraFields(newFields);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Convertim array-ul inapoi in JSON Object
    const infoExtraObj: Record<string, string> = Object.create(null);
    extraFields.forEach(item => {
      if(item.key.trim()) infoExtraObj[item.key] = item.value;
    });

    const data = { ...formData, info_extra: infoExtraObj };

    try {
      if (editMode && currentId) {
        await pb.collection('clienti').update(currentId, data);
      } else {
        await pb.collection('clienti').create(data);
      }
      setShowForm(false);
      fetchClients();
    } catch (err) {
      alert(t('error_prefix') + ": " + (err instanceof Error ? err.message : String(err)));
    }
  };

  const handleDelete = async (id: string) => {
    if (confirm(t('confirm_delete_client'))) {
      await pb.collection('clienti').delete(id);
      fetchClients();
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-50">
      <Sidebar />
      <main className="flex-1 w-full px-4 md:px-8 pt-16 md:pt-8 pb-8 overflow-y-auto">
        <div className="flex justify-between items-center mb-8 border-b border-slate-200 pb-6">
            <div className="flex items-center gap-2"><h1 className="text-2xl font-bold text-slate-800 tracking-tight">{t('clients_library')}</h1><GhidPagina id="clients"/></div>
            {!showForm && (
                <button data-tour="clienti-adauga" onClick={handleOpenCreate} className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-lg shadow-sm font-semibold text-sm transition">
                    + {t('add_client')}
                </button>
            )}
        </div>

        {!selectedClient && !showForm && <div className="mb-4 flex flex-wrap items-center gap-3"><input type="search" aria-label="Caută clienți" placeholder="Caută după nume, CUI, contact sau agent" value={cauta} onChange={e => setCauta(e.target.value)} className="w-full max-w-md rounded-lg border border-slate-300 bg-white p-2.5 text-sm"/>{total > clients.length && <span className="text-sm text-slate-500">Primii {clients.length} din {total}. Caută pentru ceilalți.</span>}</div>}
        {selectedClient && !showForm && <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-indigo-100 bg-indigo-50 px-4 py-2 text-sm text-indigo-800"><span>Client selectat din căutare</span><button type="button" onClick={() => router.push('/clienti')} className="font-semibold underline">Arată toți clienții</button></div>}
        {!showForm && loading && <div role="status" className="mb-4 text-sm text-slate-500">Se încarcă clienții…</div>}
        {!showForm && loadError && <div role="alert" className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Clienții nu au putut fi încărcați. <button type="button" onClick={() => void fetchClients()} className="font-semibold underline">Reîncearcă</button></div>}
        {!showForm && selectedClient && !loading && !loadError && !clients.length && <div className="p-4 text-sm text-slate-500">Clientul nu mai există sau nu este accesibil.</div>}
        {showForm ? (
            <div className="bg-white p-6 md:p-8 rounded-xl shadow-sm border border-slate-200 max-w-4xl mx-auto">
                <h2 className="text-xl font-bold text-slate-800 mb-4">{editMode ? t('edit_client') : t('new_client')}</h2>
                <form onSubmit={handleSave}>
                    <div className="grid grid-cols-2 gap-4 mb-4">
                        <div>
                            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">{t('client_name_required')}</label>
                            <input type="text" className="w-full border border-slate-300 p-2.5 rounded-lg text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition" required 
                                value={formData.nume} onChange={e => setFormData({...formData, nume: e.target.value})} />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-500 uppercase">{t('cui_cif')}</label>
                            <input type="text" className="w-full border border-slate-300 p-2.5 rounded-lg text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition" 
                                value={formData.cui} onChange={e => setFormData({...formData, cui: e.target.value})} />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-500 uppercase">{t('contact_person_label')}</label>
                            <input type="text" className="w-full border border-slate-300 p-2.5 rounded-lg text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition" 
                                value={formData.persoana_contact} onChange={e => setFormData({...formData, persoana_contact: e.target.value})} />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-500 uppercase">{t('email')}</label>
                            <input type="email" className="w-full border border-slate-300 p-2.5 rounded-lg text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition" 
                                value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-500 uppercase">{t('phone')}</label>
                            <input type="text" className="w-full border border-slate-300 p-2.5 rounded-lg text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition" 
                                value={formData.telefon} onChange={e => setFormData({...formData, telefon: e.target.value})} />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-500 uppercase">{t('address')}</label>
                            <input type="text" className="w-full border border-slate-300 p-2.5 rounded-lg text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition" 
                                value={formData.adresa} onChange={e => setFormData({...formData, adresa: e.target.value})} />
                        </div>
                        <label><span className="block text-xs font-bold text-slate-500 uppercase">Agent care se ocupă de client</span>
                            <select className="w-full border border-slate-300 p-2.5 rounded-lg text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition bg-white" value={formData.agent} onChange={e => setFormData({...formData, agent: e.target.value})}><option value="">Nealocat</option>{agenti.filter(a => a.activ !== false || a.id === formData.agent).map(a => <option key={a.id} value={a.id}>{a.nume}</option>)}</select></label>
                        <label><span className="block text-xs font-bold text-slate-500 uppercase">Nr. Registrul Comerțului (opțional)</span>
                            <input type="text" className="w-full border border-slate-300 p-2.5 rounded-lg text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition"
                                value={formData.nr_reg_com} onChange={e => setFormData({...formData, nr_reg_com: e.target.value})} /></label>
                        <label><span className="block text-xs font-bold text-slate-500 uppercase">Cont bancar (opțional)</span>
                            <input type="text" className="w-full border border-slate-300 p-2.5 rounded-lg text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition"
                                value={formData.cont_bancar} onChange={e => setFormData({...formData, cont_bancar: e.target.value})} /></label>
                    </div>

                    {/* ZONA CAMPURI EXTRA / CUSTOM */}
                    <div className="border-t pt-4 mt-4">
                        <label className="block text-sm font-bold text-slate-700 mb-2">{t('extra_info_label')}</label>
                        <div className="space-y-2 mb-3">
                            {extraFields.map((field, index) => (
                                <div key={index} className="flex gap-2">
                                    <input placeholder="Ex: Preț Banner" className="border border-slate-300 p-2 rounded-lg w-1/3 text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
                                        value={field.key} onChange={e => updateExtraField(index, 'key', e.target.value)} />
                                    <input placeholder="Ex: 10 EUR/mp" className="border border-slate-300 p-2 rounded-lg w-1/2 text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
                                        value={field.value} onChange={e => updateExtraField(index, 'value', e.target.value)} />
                                    <button type="button" onClick={() => removeExtraField(index)} className="text-red-500 hover:text-red-700 font-bold px-2">X</button>
                                </div>
                            ))}
                        </div>
                        <button type="button" onClick={addExtraField} className="text-sm text-blue-600 hover:underline">+ {t('add_row')}</button>
                    </div>

                    <div className="flex justify-end gap-3 mt-6 border-t border-slate-200 pt-4">
                        <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2.5 text-slate-600 hover:bg-slate-100 rounded-lg font-semibold text-sm transition">{t('cancel')}</button>
                        <button type="submit" className="px-6 py-2.5 bg-blue-600 text-white rounded-lg font-semibold text-sm shadow-sm hover:bg-blue-700 transition">{t('save')}</button>
                    </div>
                </form>
            </div>
        ) : (
            <div data-tour="clienti-lista" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {!loading && clients.map(client => (
                    <div key={client.id} className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 hover:shadow-md transition">
                        <div className="flex justify-between items-start mb-2">
                            <h3 className="font-bold text-lg text-slate-800">{client.nume}</h3>
                            <div className="flex gap-1">
                                <button onClick={() => handleOpenEdit(client)} className="text-blue-500 hover:bg-blue-50 p-1 rounded"><Pencil size={16} aria-hidden="true"/></button>
                                <button onClick={() => handleDelete(client.id)} className="text-red-500 hover:bg-red-50 p-1 rounded"><Trash2 size={16} aria-hidden="true"/></button>
                            </div>
                        </div>
                        {client.expand?.agent?.nume && <p className="mb-1 text-xs font-semibold text-indigo-700">Agent: {client.expand.agent.nume}</p>}
                        {client.persoana_contact && <p className="text-sm text-slate-600">{client.persoana_contact}</p>}
                        {client.email && <p className="text-sm text-slate-500">{client.email}</p>}
                        {client.telefon && <p className="text-sm text-slate-500">{client.telefon}</p>}
                        
                        {/* Afisare preview campuri extra */}
                        {client.info_extra && Object.keys(client.info_extra).length > 0 && (
                            <div className="mt-3 pt-3 border-t border-slate-100 text-xs">
                                <p className="font-semibold text-slate-400 mb-1">{t('info_specific')}</p>
                                {Object.entries(client.info_extra).slice(0, 3).map(([k, v]) => (
                                    <div key={k} className="flex justify-between text-slate-600">
                                        <span>{k}:</span>
                                        <span className="font-medium">{String(v ?? "")}</span>
                                    </div>
                                ))}
                                {Object.keys(client.info_extra).length > 3 && <span className="text-slate-400 italic">{t('and_more')}</span>}
                            </div>
                        )}
                    </div>
                ))}
            </div>
        )}
      </main>
    </div>
  );
}
