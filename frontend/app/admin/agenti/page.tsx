"use client";
import { useState, useEffect } from 'react';
import pb from '@/lib/pocketbase';
import Sidebar from "@/components/Sidebar";
import { useLanguage } from "@/context/LanguageContext";

type PersonTag = { id: string; nume: string; culoare: string };
type SalesAgent = {
  id: string; nume: string; email: string; telefon: string; tag_id?: string;
  expand?: { tag_id?: PersonTag };
};

export default function AdminAgenti() {
  const { t } = useLanguage();
  const [agenti, setAgenti] = useState<SalesAgent[]>([]);
  const [tags, setTags] = useState<PersonTag[]>([]); // Lista tag-uri persoane
  const [nume, setNume] = useState("");
  const [email, setEmail] = useState("");
  const [telefon, setTelefon] = useState("");
  const [selectedTag, setSelectedTag] = useState(""); // ID-ul tag-ului selectat
  const [editId, setEditId] = useState<string | null>(null);

  const loadData = () => {
    pb.collection('agenti_vanzari').getFullList<SalesAgent>({ sort: 'nume', expand: 'tag_id' })
      .then(setAgenti).catch(console.error);
    pb.collection('global_tags').getFullList<PersonTag>({ filter: 'tip="persoana"', sort: 'nume' })
      .then(setTags).catch(console.error);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const data = { 
          nume, 
          email, 
          telefon, 
          activ: true,
          tag_id: selectedTag || null // Salvam relatia cu tag-ul
      };
      
      if (editId) {
        await pb.collection('agenti_vanzari').update(editId, data);
      } else {
        await pb.collection('agenti_vanzari').create(data);
      }
      
      setNume(""); setEmail(""); setTelefon(""); setSelectedTag(""); setEditId(null);
      loadData();
    } catch (err) {
      alert("Eroare: " + (err instanceof Error ? err.message : String(err)));
    }
  };

  const handleEdit = (a: SalesAgent) => {
    setNume(a.nume);
    setEmail(a.email);
    setTelefon(a.telefon);
    setSelectedTag(a.tag_id || ""); // Precompletam tag-ul
    setEditId(a.id);
  };

  const handleDelete = async (id: string) => {
    if (confirm(t('admin_delete_agent'))) {
      await pb.collection('agenti_vanzari').delete(id);
      loadData();
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-50">
      <Sidebar />
      <main className="flex-1 ml-64 p-8">
        <h1 className="text-2xl font-bold mb-6 text-slate-800">{t('admin_agenti_title')}</h1>

        <div className="bg-white p-6 rounded-lg shadow-sm border border-slate-200 mb-8">
          <h2 className="font-bold text-lg mb-4 text-slate-700">{editId ? t('admin_edit_agent') : t('admin_add_agent')}</h2>
          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
            <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">{t('name')}</label>
                <input className="border p-2 rounded w-full outline-none focus:border-blue-500" value={nume} onChange={e => setNume(e.target.value)} required placeholder={t('admin_placeholder_name')} />
            </div>
            <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">{t('email')}</label>
                <input className="border p-2 rounded w-full outline-none focus:border-blue-500" value={email} onChange={e => setEmail(e.target.value)} placeholder={t('admin_placeholder_email')} />
            </div>
            <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">{t('phone')}</label>
                <input className="border p-2 rounded w-full outline-none focus:border-blue-500" value={telefon} onChange={e => setTelefon(e.target.value)} placeholder={t('admin_placeholder_phone')} />
            </div>
            
            {/* SELECTOR TAG */}
            <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">{t('tag_associated')}</label>
                <select className="border p-2 rounded w-full outline-none focus:border-blue-500 bg-white" value={selectedTag} onChange={e => setSelectedTag(e.target.value)}>
                    <option value="">-- {t('no_tag')} --</option>
                    {tags.map(t => (
                        <option key={t.id} value={t.id}>{t.nume}</option>
                    ))}
                </select>
            </div>

            <div className="flex gap-2">
              <button type="submit" className={`flex-1 py-2 px-4 rounded text-white font-bold ${editId ? 'bg-amber-500 hover:bg-amber-600' : 'bg-blue-600 hover:bg-blue-700'}`}>
                {editId ? t('save') : t('add_btn')}
              </button>
              {editId && <button type="button" onClick={() => { setEditId(null); setNume(""); setEmail(""); setTelefon(""); setSelectedTag(""); }} className="bg-slate-200 px-4 rounded text-slate-600 font-bold">{t('cancel')}</button>}
            </div>
          </form>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-100 text-slate-500 uppercase text-xs">
              <tr>
                <th className="p-4 border-b">{t('name')}</th>
                <th className="p-4 border-b">{t('email')}</th>
                <th className="p-4 border-b">{t('phone')}</th>
                <th className="p-4 border-b">{t('tag_associated')}</th>
                <th className="p-4 border-b text-right">{t('actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {agenti.map(a => (
                <tr key={a.id} className="hover:bg-slate-50">
                  <td className="p-4 font-bold text-slate-700">{a.nume}</td>
                  <td className="p-4 text-slate-600">{a.email || "-"}</td>
                  <td className="p-4 text-slate-600">{a.telefon || "-"}</td>
                  <td className="p-4">
                      {a.expand?.tag_id ? (
                          <span className="px-2 py-1 rounded text-xs font-bold text-white" style={{ backgroundColor: a.expand.tag_id.culoare || '#94a3b8' }}>
                              {a.expand.tag_id.nume}
                          </span>
                      ) : <span className="text-slate-300 text-xs italic">{t('no_tag')}</span>}
                  </td>
                  <td className="p-4 text-right">
                    <button onClick={() => handleEdit(a)} className="text-blue-600 font-bold mr-4 hover:underline">{t('edit')}</button>
                    <button onClick={() => handleDelete(a.id)} className="text-red-500 font-bold hover:underline">{t('delete')}</button>
                  </td>
                </tr>
              ))}
              {agenti.length === 0 && <tr><td colSpan={5} className="p-8 text-center text-slate-400">{t('no_results')}</td></tr>}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}
