"use client";
import { ganttUserIds } from "@/lib/appNavigation";
import AdminOperatorAlertsSettings from "@/components/AdminOperatorAlertsSettings";
import AdminOperatorReportsSettings from '@/components/AdminOperatorReportsSettings';
import AdminSurveyAccessSettings from '@/components/AdminSurveyAccessSettings';
import { settingsObject } from "@/lib/serverPaths";
import React, { useState, useEffect } from 'react';
import pb from '@/lib/pocketbase';
import Link from 'next/link';
import { useAuth } from '@/context/AuthProvider';
import { identityPatch, loginMode, LOGIN_PATTERN, type LoginMode } from '@/lib/loginIdentity';
import Sidebar from "@/components/Sidebar";
import { useLanguage } from "@/context/LanguageContext";
import { 
  Users, 
  ShieldCheck, 
  Settings, 
  Save, 
  Eye, 
  Edit3, 
  Ban,
  Monitor,
  CheckCircle2,
  ClipboardList,
  AlertTriangle
} from 'lucide-react';
import {
  ComenziDefaultsConfig,
  EMPTY_COMENZI_DEFAULTS,
  parseComenziDefaults,
  resolveTagNamesFromUserIds,
} from '@/lib/comenziDefaults';

const ROLE_IDS = ['admin', 'vanzari', 'proiectare', 'dtp', 'productie', 'productie_hala', 'aprovizionare', 'operator'] as const;
const ROLE_COLORS: Record<string, string> = {
  admin: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  vanzari: 'bg-blue-100 text-blue-800 border-blue-200',
  proiectare: 'bg-purple-100 text-purple-800 border-purple-200',
  dtp: 'bg-pink-100 text-pink-800 border-pink-200',
  productie: 'bg-amber-100 text-amber-800 border-amber-200',
  productie_hala: 'bg-orange-100 text-orange-800 border-orange-200',
  aprovizionare: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  operator: 'bg-slate-100 text-slate-600 border-slate-200',
};

const APP_ZONE_IDS = ['dashboard', 'zona_admin', 'cereri', 'oferte', 'lista_comenzi', 'fise_comanda', 'calendar', 'gantt', 'livrari', 'transport', 'costuri', 'produse_standard', 'cotatii_rapide', 'magazie', 'aprovizionare', 'clienti', 'mod_operator', 'mod_hala', 'meniu_contextual', 'coloana_aprov', 'pontaj', 'pontaj_admin'] as const;

/** Rute valide pentru pagina de start (după login). Folosit și la redirect la acces interzis. */
export const HOME_PAGE_OPTIONS = [
  { value: '', labelKey: 'home_option_default' as const },
  { value: '/', labelKey: 'home_option_dashboard' as const },
  { value: '/cereri', labelKey: 'home_option_cereri' as const },
  { value: '/comenzi', labelKey: 'home_option_orders' as const },
  { value: '/aprovizionare', labelKey: 'home_option_aprovizionare' as const },
  { value: '/livrari', labelKey: 'home_option_livrari' as const },
  { value: '/calendar', labelKey: 'home_option_calendar' as const },
  { value: '/productie', labelKey: 'home_option_gantt' as const },
  { value: '/magazie', labelKey: 'home_option_magazie' as const },
  { value: '/clienti', labelKey: 'home_option_clienti' as const },
  { value: '/operator', labelKey: 'home_option_operator' as const },
  { value: '/hala', labelKey: 'home_option_hala' as const },
  { value: '/pontaj', labelKey: 'home_option_pontaj' as const },
] as const;
export const HOME_PAGE_VALUES = HOME_PAGE_OPTIONS.map(o => o.value).filter(Boolean);

import type { OrderTag, OrderOption } from '@/lib/orderListModel';
type AdminUser = {
  id: string; name: string; email?: string; verified?:boolean; login_name?:string; emailVisibility?:boolean; roluri: string[]; assigned_machines: string[];
  home_page?: string; expand?: { assigned_machines?: OrderTag[] };
};
type AccessLevel = 'none' | 'view' | 'edit';

export default function AdminUsersPage() {
  const {isAdmin,isLoading,user}=useAuth();
  if (isLoading) return null;
  if (!isAdmin || !user?.id) return <p role="alert" className="p-8">Acces rezervat administratorilor.</p>;
  return <UsersWorkspace key={user.id}/>;
}

function UsersWorkspace() {
  const [mode,setMode]=useState<LoginMode>();
  const [savingUser,setSavingUser]=useState(false);
  const [passwordMin,setPasswordMin]=useState(8);
  const modern=mode==='local'||mode==='mixed';
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState<'users' | 'roles' | 'order_defaults' | 'operator_alerts' | 'operator_reports' | 'surveys'>('users');

  const AVAILABLE_ROLES = ROLE_IDS.map(id => ({ id, labelKey: `role_${id}` as const, color: ROLE_COLORS[id] }));
  const APP_ZONES = APP_ZONE_IDS.map(id => ({ id, labelKey: `zone_${id}` as const }));
  
  // --- STATE UTILIZATORI ---
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [machinesTags, setMachinesTags] = useState<OrderTag[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [ganttUsers, setGanttUsers] = useState<string[]>([]);
  const [showGantt, setShowGantt] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [currentId, setCurrentId] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    name: '',
    login_name: '',
    email: '',
    password: '',
    passwordConfirm: '',
    roluri: [] as string[],
    assigned_machines: [] as string[],
    home_page: '',
  });

  // --- STATE PERMISIUNI ---
  const [permissions, setPermissions] = useState<Record<string, Record<string, AccessLevel>>>({});
  const [selectedRoleForConfig, setSelectedRoleForConfig] = useState<string | null>(null);

  // --- STATE DEFAULTS COMANDĂ NOUĂ ---
  const [settingsId, setSettingsId] = useState<string | null>(null);
  const [orderDefaults, setOrderDefaults] = useState<ComenziDefaultsConfig>({ ...EMPTY_COMENZI_DEFAULTS });
  const [statusesList, setStatusesList] = useState<OrderOption[]>([]);
  const [prioritiesList, setPrioritiesList] = useState<OrderOption[]>([]);
  const [personTags, setPersonTags] = useState<OrderTag[]>([]);
  const [savingOrderDefaults, setSavingOrderDefaults] = useState(false);
  const [showExtraDefaults, setShowExtraDefaults] = useState(false);

  // --- 1. FETCH DATE ---
  const fetchData = async () => {
    setLoading(true);
    try {
      const [userRecords,methods] = await Promise.all([
        pb.collection('users').getFullList<AdminUser>({sort:'-created',expand:'assigned_machines',requestKey:null}),
        pb.collection('users').listAuthMethods({requestKey:null}).catch(()=>null),
      ]);
      setUsers(userRecords);
      setMode(methods ? loginMode(methods.password.identityFields) : undefined);
      if (methods?.password.identityFields.includes('login_name')) {
        void fetch('/api/admin/security',{cache:'no-store',headers:{Authorization:'Bearer '+pb.authStore.token}})
          .then(res=>res.ok?res.json():null).then(data=>{if(data?.min)setPasswordMin(data.min);}).catch(()=>{});
      }

      const tags = await pb.collection('global_tags').getFullList<OrderTag>({
          filter: 'tip="utilaj" && activ=true', 
          sort: 'nume' 
      });
      setMachinesTags(tags);

      const permsRecords = await pb.collection('role_permissions').getFullList<{ role_id: string; permissions: Record<string, AccessLevel> }>();
      
      const loadedPerms: typeof permissions = {};
      ROLE_IDS.forEach(r => loadedPerms[r] = {});
      permsRecords.forEach((rec) => {
          if (rec.role_id && rec.permissions) {
              loadedPerms[rec.role_id] = rec.permissions;
          }
      });
      setPermissions(loadedPerms);

      const [statusRes, priorityRes, personTagsRes, settingsRes] = await Promise.all([
        pb.collection('workflow_statuses').getFullList<OrderOption>({ sort: 'ordine' }).catch(() => []),
        pb.collection('workflow_priorities').getFullList<OrderOption>({ sort: 'ordine' }).catch(() => []),
        pb.collection('global_tags').getFullList<OrderTag>({ filter: 'tip="persoana" && activ=true', sort: 'nume' }).catch(() => []),
        pb.collection('app_settings').getList(1, 1).catch(() => ({ items: [] })),
      ]);
      setStatusesList(statusRes);
      setPrioritiesList(priorityRes);
      setPersonTags(personTagsRes);
      if (settingsRes.items?.length > 0) {
        const item = settingsRes.items[0];
        setSettingsId(item.id);
        setGanttUsers(ganttUserIds(item.comenzi_defaults));
        setOrderDefaults(parseComenziDefaults(item.comenzi_defaults));
      }

    } catch (err) {
      console.error("Eroare la incarcare date", err);
    } finally {
      setLoading(false);
    }
  };

  const loadUsers = React.useEffectEvent(fetchData);
  useEffect(() => { void loadUsers(); }, []);
  useEffect(() => {
    if (!users.length || !window.location.hash.startsWith('#admin-user-')) return;
    const anchor = window.location.hash.slice(1);
    const frame = requestAnimationFrame(() => document.getElementById(anchor)?.scrollIntoView({ block: 'center' }));
    return () => cancelAnimationFrame(frame);
  }, [users]);


  // --- 2. LOGICĂ FORMULAR USER ---
  const handleOpenCreate = () => {
    setShowGantt(false);
    setEditMode(false);
    setFormData({ name: '', login_name:'', email: '', password: '', passwordConfirm: '', roluri: [], assigned_machines: [], home_page: '' });
    setShowForm(true);
  };

  const handleOpenEdit = (user: AdminUser) => {
    setShowGantt(ganttUsers.includes(user.id));
    setEditMode(true);
    setCurrentId(user.id);
    setFormData({
      name: user.name || '',
      email: user.email || '',
      login_name: user.login_name || '',
      password: '',
      passwordConfirm: '',
      roluri: user.roluri || [],
      assigned_machines: user.assigned_machines || [],
      home_page: user.home_page || '',
    });
    setShowForm(true);
  };

  const original=editMode ? users.find(user=>user.id===currentId) : undefined;
  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mode || savingUser) return;
    setSavingUser(true);
    try {
      if(editMode && !original) throw Error('Redeschide formularul pentru acest cont.');
      const methods=await pb.collection('users').listAuthMethods({requestKey:null});
      if(loginMode(methods.password.identityFields)!==mode) throw Error('Configurația s-a schimbat. Reîncarcă pagina înainte de salvare.');
      const identity=identityPatch(mode,formData.login_name,formData.email,original);
      if(original?.email && identity.email!==undefined && !window.confirm('Modifici adresa de e-mail a acestui cont? Verifică noua adresă înainte de salvare.'))return;
      const dataToSend = {
        name: formData.name,
        ...identity,
        roluri: formData.roluri || [],
        assigned_machines: formData.assigned_machines || [],
        home_page: formData.home_page || "",
        ...(formData.password ? {password:formData.password,passwordConfirm:formData.passwordConfirm}:{}),
      };

      const wantsPasswordChange = !!(formData.password && formData.password.length > 0);
      if (!editMode || wantsPasswordChange) {
        if (!formData.password || formData.password.length < passwordMin) {
          alert(`Parola trebuie să aibă minimum ${passwordMin} caractere.`);
          return;
        }
        if (formData.password !== formData.passwordConfirm) {
          alert(t('passwords_dont_match'));
          return;
        }

      }

      let savedUserId = currentId;
      if (editMode) {
        if (!currentId) {
          alert('ID utilizator lipsă — redeschide formularul de editare.');
          return;
        }
        await pb.collection('users').update(currentId, dataToSend);
      } else {
        const created = await pb.collection('users').create(dataToSend);
        savedUserId = created.id;
      }
      if (savedUserId && (showGantt !== ganttUsers.includes(savedUserId))) {
        const settings = settingsId ? await pb.collection('app_settings').getOne(settingsId, {fields: 'comenzi_defaults'}) : null;
        const defaults = settingsObject(settings?.comenzi_defaults);
        const ids = new Set(ganttUserIds(defaults));
        if (showGantt) ids.add(savedUserId); else ids.delete(savedUserId);
        const payload = {comenzi_defaults: {...defaults, ui_preferences: {...settingsObject(defaults.ui_preferences), gantt_user_ids: [...ids]}}};
        if (settingsId) await pb.collection('app_settings').update(settingsId, payload);
        else { const created = await pb.collection('app_settings').create(payload); setSettingsId(created.id); }
      }
      setShowForm(false);
      fetchData();
    } catch (err) {
      const fields=(err as {response?:{data?:Record<string,unknown>}})?.response?.data;
      if(fields?.login_name){alert('Nume de utilizator invalid sau deja folosit.');return;}
      if(fields?.email){alert('Adresa de e-mail nu este validă sau este deja folosită.');return;}
      const details = err && typeof err === 'object' && (('data' in err && err.data) || ('response' in err && err.response)) || {};
      const fieldMsgs = Object.entries(details)
        .map(([k, v]: [string, unknown]) => {
          const msg = (v && typeof v === 'object' && 'message' in v && v.message) || (typeof v === 'string' ? v : JSON.stringify(v));
          return `${k}: ${msg}`;
        })
        .filter(Boolean)
        .join('\n');
      alert(
        (t('error_prefix') || 'Eroare') +
          ': ' +
          ((err instanceof Error && err.message) || 'Salvare eșuată') +
          (fieldMsgs ? '\n\n' + fieldMsgs : '')
      );
    } finally { setSavingUser(false); }
  };

  const handleDeleteUser = async (id: string) => {
    if (confirm(t('confirm_delete_user'))) {
      try {
        await pb.collection('users').delete(id);
        setUsers(prev => prev.filter(u => u.id !== id));
      } catch (e) {
        alert(t('error_delete_user') + ": " + (e instanceof Error ? e.message : String(e)));
      }
    }
  };

  const toggleRole = (roleId: string) => {
    setFormData(prev => {
      const exists = prev.roluri.includes(roleId);
      const newRoles = exists ? prev.roluri.filter(r => r !== roleId) : [...prev.roluri, roleId];
      return { ...prev, roluri: newRoles };
    });
  };

  const toggleMachine = (machineId: string) => {
    setFormData(prev => {
      const exists = prev.assigned_machines.includes(machineId);
      if (exists) return { ...prev, assigned_machines: prev.assigned_machines.filter(m => m !== machineId) };
      return { ...prev, assigned_machines: [...prev.assigned_machines, machineId] };
    });
  };

  // --- 3. LOGICĂ PERMISIUNI (TAB 2) ---
  const handlePermissionChange = (roleId: string | null, zoneId: string, level: AccessLevel) => {
    if (!roleId) return;
    setPermissions(prev => ({
      ...prev,
      [roleId]: { ...prev[roleId], [zoneId]: level }
    }));
  };

  const getUserPersonTag = (userId: string) =>
    personTags.find((t) => t.user_associated === userId);

  const toggleDefaultUser = (userId: string) => {
    setOrderDefaults((prev) => {
      const ids = prev.default_user_ids ?? [];
      const exists = ids.includes(userId);
      return {
        ...prev,
        default_user_ids: exists ? ids.filter((id) => id !== userId) : [...ids, userId],
      };
    });
  };

  const toggleDefaultMachine = (machineName: string) => {
    setOrderDefaults((prev) => {
      const tags = prev.tags_utilaje ?? [];
      const exists = tags.includes(machineName);
      return {
        ...prev,
        tags_utilaje: exists ? tags.filter((n) => n !== machineName) : [...tags, machineName],
      };
    });
  };

  const collectPreviewPersoane = () => {
    const names = resolveTagNamesFromUserIds(orderDefaults.default_user_ids ?? [], personTags);
    return names.length ? names.join(', ') : '—';
  };

  const saveOrderDefaults = async () => {
    setSavingOrderDefaults(true);
    try {
      const currentSettings = settingsId ? await pb.collection('app_settings').getOne(settingsId, { fields: 'comenzi_defaults' }) : null;
      const payload = {
        comenzi_defaults: {
          ...(currentSettings?.comenzi_defaults || {}),
          ...orderDefaults,
          status: orderDefaults.status || undefined,
          prioritate: orderDefaults.prioritate || undefined,
          tip_deadline: orderDefaults.tip_deadline || undefined,
          tip_livrare: orderDefaults.tip_livrare || undefined,
        },
      };
      if (settingsId) {
        await pb.collection('app_settings').update(settingsId, payload);
      } else {
        const rec = await pb.collection('app_settings').create(payload);
        setSettingsId(rec.id);
      }
      alert(`${t('order_defaults_saved')}`);
    } catch (err) {
      alert(t('error_prefix') + ': ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setSavingOrderDefaults(false);
    }
  };

  const savePermissions = async () => {
    if (!selectedRoleForConfig) {
        alert(t('select_role_alert'));
        return;
    }
    const permsToSave = permissions[selectedRoleForConfig] || {};

    try {
        const { items } = await pb.collection('role_permissions').getList<{ id: string }>(1, 1, {
            filter: pb.filter('role_id={:role}', { role: selectedRoleForConfig }),
            fields: 'id',
        });
        const existingRecord = items[0];

        if (existingRecord) {
            await pb.collection('role_permissions').update(existingRecord.id, { permissions: permsToSave });
        } else {
            await pb.collection('role_permissions').create({ role_id: selectedRoleForConfig, permissions: permsToSave });
        }
        alert(`${t('permissions_saved_for')} ${selectedRoleForConfig}!`);
    } catch (err) {
        alert(t('error_save_permissions') + ": " + (err instanceof Error ? err.message : String(err)));
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-50">
      <Sidebar />

      <main className="w-full md:ml-64 p-4 md:p-8 transition-all duration-300">
        {/* Header cu Tabs */}
        <div className="flex flex-col gap-6 mb-8 mt-12 md:mt-0">
            <div>
                <h1 className="text-3xl font-bold text-slate-800">{t('admin_system_title')}</h1>
                <p className="text-slate-500 mt-1">{t('admin_system_subtitle')}</p>
            </div>

            <div className="flex flex-wrap gap-1 bg-slate-200/50 p-1 rounded-lg w-fit">
                <button 
                    onClick={() => setActiveTab('users')}
                    className={`px-4 py-2 rounded-md flex items-center gap-2 font-bold text-sm transition-all ${activeTab === 'users' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                >
                    <Users size={16} /> {t('tab_users')}
                </button>
                <button 
                    onClick={() => setActiveTab('roles')}
                    className={`px-4 py-2 rounded-md flex items-center gap-2 font-bold text-sm transition-all ${activeTab === 'roles' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                >
                    <ShieldCheck size={16} /> {t('tab_permissions')}</button>
                <button 
                    onClick={() => setActiveTab('order_defaults')}
                    className={`px-4 py-2 rounded-md flex items-center gap-2 font-bold text-sm transition-all ${activeTab === 'order_defaults' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                >
                    <ClipboardList size={16} /> {t('tab_order_defaults')}</button>
                <button type="button" onClick={() => setActiveTab('operator_alerts')} className={`px-4 py-2 rounded-md font-bold text-sm ${activeTab === 'operator_alerts' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>Alerte operatori</button>
                <button type="button" onClick={() => setActiveTab('operator_reports')} className={`rounded-md px-4 py-2 text-sm font-bold ${activeTab === 'operator_reports' ? 'bg-white text-red-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>Semnalări și mențiuni</button>
                <button type="button" onClick={() => setActiveTab('surveys')} className={`rounded-md px-4 py-2 text-sm font-bold ${activeTab === 'surveys' ? 'bg-white text-cyan-700 shadow-sm' : 'text-slate-500'}`}>Relevee</button>
            </div>
        </div>

        {activeTab === 'operator_reports' && <AdminOperatorReportsSettings />}
        {activeTab === 'surveys' && <AdminSurveyAccessSettings />}
        {activeTab === 'operator_alerts' && <AdminOperatorAlertsSettings />}
        {/* --- TAB 1: UTILIZATORI --- */}
        {activeTab === 'users' && (
           <div className="animate-in fade-in slide-in-from-bottom-2 duration-300">
             <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
               <Link href="/admin/securitate" className="text-sm font-semibold text-indigo-700">Securitate și autentificare →</Link>
               {!loading && !mode && <span role="alert">Nu pot verifica metodele de login. Reîncarcă pagina.</span>}
               {!showForm && (
                 <button disabled={!mode||loading} onClick={handleOpenCreate} className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg shadow-sm font-bold flex items-center gap-2 text-sm transition-transform active:scale-95">
                   <span>+</span> {t('add_user')}
                 </button>
               )}
             </div>

             {showForm ? (
               <div className="bg-white p-6 rounded-xl shadow-lg border border-slate-200 max-w-4xl mx-auto">
                 <div className="flex justify-between items-center mb-6 border-b pb-4">
                     <h2 className="text-xl font-bold text-slate-800">{editMode ? t('edit_user') : t('new_user')}</h2>
                     <button onClick={() => setShowForm(false)} className="text-slate-400 hover:text-slate-600">✕</button>
                 </div>
                 
                 <form onSubmit={handleSaveUser} className="space-y-6">
                   <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                       <div className="space-y-4">
                           <div>
                               <label className="block text-xs font-bold text-slate-500 uppercase mb-1">{t('full_name')}</label>
                               <input type="text" className="w-full border border-slate-300 p-2.5 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} required placeholder={t('admin_placeholder_name')} />
                           </div>
                           {modern && <div>
                             <label htmlFor="login-name" className="block text-xs font-bold text-slate-600 mb-1">{t('login_username')}</label>
                             <input id="login-name" autoComplete="off" autoCapitalize="none" spellCheck={false} pattern={LOGIN_PATTERN}
                               className="w-full rounded-lg border border-slate-300 p-2.5" placeholder="ion.popescu" maxLength={48}
                               value={formData.login_name} onChange={e=>setFormData({...formData,login_name:e.target.value.toLowerCase()})}
                               required={mode==='local'||!editMode||!!original?.login_name||!formData.email}/>
                             <p className="mt-1 text-xs text-slate-500">3–48 caractere. Începe cu o literă sau cifră. Folosește a–z, 0–9, punct, cratimă sau _.</p>
                           </div>}
                           <div>
                             <label htmlFor="user-email" className="block text-xs font-bold text-slate-600 mb-1">{modern?'E-mail privat (opțional)':t('email_login')}</label>
                             <input id="user-email" type="email" autoComplete="off" className="w-full border border-slate-300 p-2.5 rounded-lg"
                               value={formData.email} onChange={e=>setFormData({...formData,email:e.target.value})}
                               required={!modern && (!editMode||original?.email!==undefined)} placeholder={t('admin_placeholder_email')}/>
                             <p className="mt-1 text-xs text-slate-500">
                               {formData.email ? (original?.verified && original.email===formData.email ? 'Adresă verificată' : 'Adresă neverificată') : original && original.email===undefined?'Adresă privată. Lasă gol pentru a o păstra.':'Fără adresă de e-mail'}
                               {mode==='mixed' && ' În modul mixt, adresa salvată permite și autentificarea.'}
                               {mode==='local' && ' Autentificarea se face numai cu numele de utilizator.'}
                             </p>
                           </div>
                           <div className="pt-2">
                                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">{editMode ? t('password_reset_optional') : t('password')}</label>
                                <input type="password" className="w-full border border-slate-300 p-2.5 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none mb-2" placeholder={editMode ? t('leave_empty_no_change') : 'Minimum '+passwordMin+' caractere'} value={formData.password} onChange={e => setFormData({...formData, password: e.target.value})} required={!editMode} autoComplete="new-password" minLength={passwordMin} />
                                <input type="password" className="w-full border border-slate-300 p-2.5 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none" placeholder={t('password_confirm_placeholder')} value={formData.passwordConfirm} onChange={e => setFormData({...formData, passwordConfirm: e.target.value})} required={!editMode} autoComplete="new-password" minLength={passwordMin} />
                           </div>
                           <div>
                               <label className="block text-xs font-bold text-slate-500 uppercase mb-1">{t('home_page_label')}</label>
                               <select className="w-full border border-slate-300 p-2.5 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none bg-white" value={formData.home_page} onChange={e => setFormData({...formData, home_page: e.target.value})} title={t('home_page_label')}>
                                   {HOME_PAGE_OPTIONS.map(opt => (
                                       <option key={opt.value || 'default'} value={opt.value}>{t(opt.labelKey)}</option>
                                   ))}
                               </select>
                               <p className="text-[10px] text-slate-400 mt-1">{t('home_page_hint')}</p>
                               <label className="mt-3 flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={showGantt} onChange={(event) => setShowGantt(event.target.checked)} /> Afișează Gantt în sidebar pentru acest utilizator</label>
                               <p className="text-[10px] text-slate-400">Ascuns implicit. Permisiunile rolului pentru Gantt se aplică în continuare.</p>
                           </div>
                       </div>

                       <div className="space-y-4">
                           <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                               <label className="block text-xs font-bold text-slate-500 uppercase mb-3">{t('active_roles')}</label>
                               <div className="grid grid-cols-2 gap-2">
                                   {AVAILABLE_ROLES.map(role => (
                                       <label key={role.id} className={`flex items-center gap-2 p-2 rounded border cursor-pointer transition select-none ${formData.roluri.includes(role.id) ? 'bg-indigo-50 border-indigo-200 shadow-sm' : 'bg-white border-slate-200 hover:border-indigo-300'}`}>
                                           <input type="checkbox" className="accent-indigo-600 w-4 h-4" checked={formData.roluri.includes(role.id)} onChange={() => toggleRole(role.id)} />
                                           <span className="text-sm font-bold text-slate-700">{t(role.labelKey)}</span>
                                       </label>
                                   ))}
                               </div>
                           </div>

                           {formData.roluri.includes('operator') && (
                               <div className="bg-amber-50 p-4 rounded-lg border border-amber-200 animate-in fade-in">
                                   <div className="flex items-center gap-2 mb-2 text-amber-800 font-bold text-xs uppercase">
                                       <Monitor size={16} /> {t('machine_allocation_operator')}
                                   </div>
                                   {machinesTags.length === 0 ? (
                                       <div className="text-sm text-gray-500 italic">{t('no_machine_tags')}</div>
                                   ) : (
                                       <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-2">
                                           {machinesTags.map(machine => (
                                               <label key={machine.id} className={`flex items-center gap-2 p-1.5 rounded border cursor-pointer transition select-none ${formData.assigned_machines.includes(machine.id) ? 'bg-white border-amber-400 shadow-sm' : 'bg-white/60 border-amber-100 hover:bg-white'}`}>
                                                   <input type="checkbox" className="accent-amber-600 w-3 h-3" checked={formData.assigned_machines.includes(machine.id)} onChange={() => toggleMachine(machine.id)} />
                                                   <span className="text-xs text-slate-700 font-bold truncate">{machine.nume}</span>
                                               </label>
                                           ))}
                                       </div>
                                   )}
                               </div>
                           )}
                       </div>
                   </div>

                   <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                       <button type="button" onClick={() => setShowForm(false)} className="px-5 py-2 text-slate-600 hover:bg-slate-100 rounded-lg font-bold text-sm">{t('cancel')}</button>
                       <button type="submit" disabled={!mode||savingUser} className="disabled:opacity-50 px-6 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg shadow font-bold flex items-center gap-2 text-sm">
                           <Save size={16} /> {t('save_user')}
                       </button>
                   </div>
                 </form>
               </div>
             ) : (
               <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                 <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 text-slate-500 uppercase text-xs font-bold border-b border-slate-200">
                        <tr>
                            <th className="p-4">{t('user_col')}</th>
                            <th className="p-4">{t('roles_col')}</th>
                            <th className="p-4">{t('home_page_col')}</th>
                            <th className="p-4">{t('operator_allocation_col')}</th>
                            <th className="p-4 text-right">{t('actions')}</th>
                        </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                        {users.map(user => (
                            <tr id={`admin-user-${user.id}`} key={user.id} className="hover:bg-slate-50 target:bg-indigo-50 transition group">
                                <td className="p-4">
                                    <div className="font-bold text-slate-800">{user.name}</div>
                                    {modern && <div className="text-sm font-mono text-indigo-700">{user.login_name || 'Nume de login neatribuit'}</div>}
                                    <div className="text-slate-500 text-xs">{user.verified ? 'E-mail verificat' : user.email===undefined ? 'E-mail privat' : user.email ? 'E-mail neverificat' : 'Fără e-mail'}</div>
                                </td>
                                <td className="p-4">
                                    <div className="flex flex-wrap gap-1">
                                    {user.roluri?.map((roleId: string) => {
                                        const r = AVAILABLE_ROLES.find(ar => ar.id === roleId);
                                        return <span key={roleId} className={`px-2 py-0.5 rounded text-[10px] font-bold border uppercase tracking-wider ${r?.color || 'bg-gray-100'}`}>{r ? t(r.labelKey) : roleId}</span>
                                    })}
                                    </div>
                                </td>
                                <td className="p-4">
                                    <span className="text-slate-600 text-xs font-medium">{user.home_page ? (HOME_PAGE_OPTIONS.find(o => o.value === user.home_page) ? t(HOME_PAGE_OPTIONS.find(o => o.value === user.home_page)!.labelKey) : user.home_page) : t('home_option_default')}</span>
                                </td>
                                <td className="p-4">
                                    {user.expand?.assigned_machines ? (
                                        <div className="flex flex-wrap gap-1 max-w-xs">
                                            {user.expand.assigned_machines.map((m) => (
                                                <span key={m.id} className="bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded text-[10px] font-bold">{m.nume}</span>
                                            ))}
                                        </div>
                                    ) : (
                                        <span className="text-slate-300 text-xs">-</span>
                                    )}
                                </td>
                                <td className="p-4 text-right">
                                    <div className="flex justify-end gap-2 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                                        <button onClick={() => handleOpenEdit(user)} className="p-2 text-indigo-600 hover:bg-indigo-50 rounded" title={t('edit_btn')}>
                                            <Edit3 size={16}/>
                                        </button>
                                        <button onClick={() => handleDeleteUser(user.id)} className="p-2 text-red-500 hover:bg-red-50 rounded" title={t('delete_title')}>
                                            <Ban size={16}/>
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                        </tbody>
                    </table>
                 </div>
               </div>
             )}
           </div>
        )}

        {/* --- TAB 2: TIPOLOGII & PERMISIUNI --- */}
        {activeTab === 'roles' && (
            <div className="flex flex-col lg:flex-row gap-6 h-[calc(100vh-140px)] min-h-[600px]">
                
                {/* Coloana Stângă: Lista Roluri */}
                <div className="w-full lg:w-1/4 flex flex-col gap-2 overflow-y-auto pr-1">
                    <h3 className="text-xs font-bold text-slate-400 uppercase mb-2">{t('select_typology')}</h3>
                    {AVAILABLE_ROLES.map(role => (
                        <button 
                            key={role.id}
                            onClick={() => setSelectedRoleForConfig(role.id)}
                            className={`w-full text-left p-3 rounded-lg border transition-all flex items-center justify-between group ${
                                selectedRoleForConfig === role.id 
                                ? 'bg-white border-indigo-500 shadow-md ring-1 ring-indigo-500 z-10' 
                                : 'bg-white border-slate-200 hover:border-indigo-300 hover:bg-slate-50'
                            }`}
                        >
                            <span className={`font-bold text-sm ${selectedRoleForConfig === role.id ? 'text-indigo-700' : 'text-slate-700'}`}>
                                {t(role.labelKey)}
                            </span>
                            {selectedRoleForConfig === role.id && <CheckCircle2 size={16} className="text-indigo-500"/>}
                        </button>
                    ))}
                </div>

                {/* Coloana Dreaptă: Configurare Permisiuni */}
                <div className="flex-1 bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex flex-col">
                    {selectedRoleForConfig ? (
                        <>
                            <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                                <div>
                                    <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                                        <Settings size={18} className="text-indigo-500"/>
                                        {t('tab_permissions')}: <span className="text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100">{AVAILABLE_ROLES.find(r => r.id === selectedRoleForConfig) && t(AVAILABLE_ROLES.find(r => r.id === selectedRoleForConfig)!.labelKey)}</span>
                                    </h2>
                                </div>
                                <button 
                                    onClick={savePermissions}
                                    className="flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white px-4 py-1.5 rounded-lg shadow-sm text-sm font-bold transition-transform active:scale-95"
                                >
                                    <Save size={16} /> {t('save')}
                                </button>
                            </div>

                            <div className="flex-1 overflow-y-auto bg-slate-50/30">
                                <div className="grid grid-cols-12 gap-2 bg-slate-100 p-3 border-b border-slate-200 text-[10px] font-bold text-slate-500 uppercase sticky top-0 z-20">
                                    <div className="col-span-5 pl-2">{t('app_zone')}</div>
                                    <div className="col-span-7 grid grid-cols-3 text-center">
                                        <div className="text-red-500">{t('forbidden')}</div>
                                        <div className="text-blue-500">{t('view_only')}</div>
                                        <div className="text-green-600">{t('full_access')}</div>
                                    </div>
                                </div>

                                <div className="divide-y divide-slate-100">
                                    {APP_ZONES.map((zone) => {
                                        const currentAccess = permissions[selectedRoleForConfig]?.[zone.id] || 'none';
                                        
                                        return (
                                            <div key={zone.id} className="grid grid-cols-12 gap-2 p-3 items-center hover:bg-white transition bg-white/50">
                                                <div className="col-span-5 font-bold text-slate-700 text-sm flex items-center gap-3 pl-2">
                                                    <div className={`w-2 h-2 rounded-full ${currentAccess === 'none' ? 'bg-slate-300' : currentAccess === 'view' ? 'bg-blue-400' : 'bg-green-500'}`}></div>
                                                    {t(zone.labelKey)}
                                                </div>
                                                <div className="col-span-7 grid grid-cols-3 text-center gap-2">
                                                    
                                                    {/* Fara Acces */}
                                                    <label className={`cursor-pointer flex justify-center py-1.5 rounded transition ${currentAccess === 'none' ? 'bg-red-50 ring-1 ring-red-200 shadow-sm opacity-100' : 'hover:bg-slate-100 opacity-40 hover:opacity-100'}`}>
                                                        <div className="flex flex-col items-center">
                                                            <Ban size={18} className={currentAccess === 'none' ? 'text-red-500' : 'text-slate-400'} />
                                                        </div>
                                                        <input type="radio" name={`perm_${selectedRoleForConfig}_${zone.id}`} className="hidden" checked={currentAccess === 'none'} onChange={() => handlePermissionChange(selectedRoleForConfig, zone.id, 'none')} />
                                                    </label>

                                                    {/* Doar Vizualizare */}
                                                    <label className={`cursor-pointer flex justify-center py-1.5 rounded transition ${currentAccess === 'view' ? 'bg-blue-50 ring-1 ring-blue-200 shadow-sm opacity-100' : 'hover:bg-slate-100 opacity-40 hover:opacity-100'}`}>
                                                        <div className="flex flex-col items-center">
                                                            <Eye size={18} className={currentAccess === 'view' ? 'text-blue-500' : 'text-slate-400'} />
                                                        </div>
                                                        <input type="radio" name={`perm_${selectedRoleForConfig}_${zone.id}`} className="hidden" checked={currentAccess === 'view'} onChange={() => handlePermissionChange(selectedRoleForConfig, zone.id, 'view')} />
                                                    </label>

                                                    {/* Editare */}
                                                    <label className={`cursor-pointer flex justify-center py-1.5 rounded transition ${currentAccess === 'edit' ? 'bg-green-50 ring-1 ring-green-200 shadow-sm opacity-100' : 'hover:bg-slate-100 opacity-40 hover:opacity-100'}`}>
                                                        <div className="flex flex-col items-center">
                                                            <Edit3 size={18} className={currentAccess === 'edit' ? 'text-green-600' : 'text-slate-400'} />
                                                        </div>
                                                        <input type="radio" name={`perm_${selectedRoleForConfig}_${zone.id}`} className="hidden" checked={currentAccess === 'edit'} onChange={() => handlePermissionChange(selectedRoleForConfig, zone.id, 'edit')} />
                                                    </label>

                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </>
                    ) : (
                        <div className="h-full flex flex-col items-center justify-center text-slate-400 bg-slate-50/50">
                            <ShieldCheck size={48} className="mb-4 text-slate-300 opacity-50" />
                            <p className="font-bold">{t('select_typology')}</p>
                            <p className="text-xs">{t('select_typology_hint')}</p>
                        </div>
                    )}
                </div>
            </div>
        )}

        {/* --- TAB 3: DEFAULTS COMANDĂ NOUĂ --- */}
        {activeTab === 'order_defaults' && (
            <div className="animate-in fade-in slide-in-from-bottom-2 duration-300 max-w-4xl">
                <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 space-y-6">
                    <div>
                        <h2 className="text-xl font-bold text-slate-800">{t('order_defaults_title')}</h2>
                        <p className="text-sm text-slate-500 mt-1">{t('order_defaults_subtitle')}</p>
                    </div>

                    <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                        <label className="block text-xs font-bold text-slate-500 uppercase mb-2">{t('order_defaults_users_title')}</label>
                        <p className="text-[11px] text-slate-400 mb-3">{t('order_defaults_users_hint')}</p>
                        {loading ? (
                            <p className="text-sm text-slate-400">{t('loading')}...</p>
                        ) : users.length === 0 ? (
                            <p className="text-sm text-slate-400 italic">—</p>
                        ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
                                {users.map((user) => {
                                    const selected = (orderDefaults.default_user_ids ?? []).includes(user.id);
                                    const linkedTag = getUserPersonTag(user.id);
                                    return (
                                        <label
                                            key={user.id}
                                            className={`flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer transition select-none ${
                                                selected ? 'bg-indigo-50 border-indigo-200 shadow-sm' : 'bg-white border-slate-200 hover:border-indigo-200'
                                            }`}
                                        >
                                            <input
                                                type="checkbox"
                                                className="accent-indigo-600 w-4 h-4 mt-0.5 shrink-0"
                                                checked={selected}
                                                onChange={() => toggleDefaultUser(user.id)}
                                            />
                                            <div className="min-w-0">
                                                <div className="text-sm font-bold text-slate-800 truncate">{user.name || user.id}</div>
                                                <div className="text-[10px] text-slate-400 font-mono truncate">{user.login_name || '—'}</div>
                                                {linkedTag ? (
                                                    <span className="inline-block mt-1 text-[10px] font-bold px-1.5 py-0.5 rounded text-white" style={{ backgroundColor: linkedTag.culoare || '#64748b' }}>
                                                        {linkedTag.nume}
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1 mt-1 text-[10px] text-amber-700 font-bold">
                                                        <AlertTriangle size={10} /> {t('order_defaults_no_tag')}
                                                    </span>
                                                )}
                                            </div>
                                        </label>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-bold text-slate-500 uppercase mb-1">{t('order_defaults_status')}</label>
                            <select
                                className="w-full border border-slate-300 p-2.5 rounded-lg bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
                                value={orderDefaults.status ?? ''}
                                onChange={(e) => setOrderDefaults((prev) => ({ ...prev, status: e.target.value }))}
                            >
                                <option value="">{t('order_defaults_none')}</option>
                                {statusesList.map((s) => (
                                    <option key={s.id} value={s.slug}>{s.nume}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-500 uppercase mb-1">{t('order_defaults_priority')}</label>
                            <select
                                className="w-full border border-slate-300 p-2.5 rounded-lg bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
                                value={orderDefaults.prioritate ?? ''}
                                onChange={(e) => setOrderDefaults((prev) => ({ ...prev, prioritate: e.target.value }))}
                            >
                                <option value="">{t('order_defaults_none')}</option>
                                {prioritiesList.map((p) => (
                                    <option key={p.id} value={p.slug}>{p.nume}</option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div>
                        <button
                            type="button"
                            onClick={() => setShowExtraDefaults((v) => !v)}
                            className="text-xs font-bold text-indigo-600 hover:text-indigo-800 uppercase tracking-wide"
                        >
                            {showExtraDefaults ? '▼' : '▶'} {t('order_defaults_extra_title')}
                        </button>
                        {showExtraDefaults && (
                            <div className="mt-4 space-y-4 p-4 bg-slate-50 rounded-lg border border-slate-200">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1">{t('order_defaults_deadline_type')}</label>
                                        <select
                                            className="w-full border border-slate-300 p-2.5 rounded-lg bg-white outline-none"
                                            value={orderDefaults.tip_deadline ?? ''}
                                            onChange={(e) => setOrderDefaults((prev) => ({ ...prev, tip_deadline: e.target.value }))}
                                        >
                                            <option value="">{t('order_defaults_none')}</option>
                                            <option value="fix">Fix</option>
                                            <option value="tbd">TBD</option>
                                            <option value="in_transe">În tranșe</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1">{t('order_defaults_logistics')}</label>
                                        <select
                                            className="w-full border border-slate-300 p-2.5 rounded-lg bg-white outline-none"
                                            value={orderDefaults.tip_livrare ?? ''}
                                            onChange={(e) => setOrderDefaults((prev) => ({ ...prev, tip_livrare: e.target.value as ComenziDefaultsConfig['tip_livrare'] }))}
                                        >
                                            <option value="">{t('order_defaults_none')}</option>
                                            <option value="livrare">Livrare</option>
                                            <option value="curier">Curier</option>
                                            <option value="ridicare">Ridicare sediu</option>
                                            <option value="montaj">Montaj</option>
                                        </select>
                                    </div>
                                </div>
                                <div className="flex flex-wrap gap-4">
                                    <label className="flex items-center gap-2 cursor-pointer select-none">
                                        <input
                                            type="checkbox"
                                            className="accent-indigo-600 w-4 h-4"
                                            checked={!!orderDefaults.este_ferma}
                                            onChange={(e) => setOrderDefaults((prev) => ({ ...prev, este_ferma: e.target.checked }))}
                                        />
                                        <span className="text-sm font-bold text-slate-700">{t('order_defaults_firm_order')}</span>
                                    </label>
                                    <label className="flex items-center gap-2 cursor-pointer select-none">
                                        <input
                                            type="checkbox"
                                            className="accent-indigo-600 w-4 h-4"
                                            checked={!!orderDefaults.in_productie}
                                            onChange={(e) => setOrderDefaults((prev) => ({ ...prev, in_productie: e.target.checked }))}
                                        />
                                        <span className="text-sm font-bold text-slate-700">{t('order_defaults_in_production')}</span>
                                    </label>
                                </div>
                                {machinesTags.length > 0 && (
                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 uppercase mb-2">{t('order_defaults_machines')}</label>
                                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-40 overflow-y-auto">
                                            {machinesTags.map((machine) => {
                                                const selected = (orderDefaults.tags_utilaje ?? []).includes(machine.nume);
                                                return (
                                                    <label
                                                        key={machine.id}
                                                        className={`flex items-center gap-2 p-2 rounded border cursor-pointer text-xs font-bold ${
                                                            selected ? 'bg-amber-50 border-amber-300' : 'bg-white border-slate-200'
                                                        }`}
                                                    >
                                                        <input
                                                            type="checkbox"
                                                            className="accent-amber-600 w-3 h-3"
                                                            checked={selected}
                                                            onChange={() => toggleDefaultMachine(machine.nume)}
                                                        />
                                                        <span className="truncate">{machine.nume}</span>
                                                    </label>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {(orderDefaults.default_user_ids ?? []).length > 0 && (
                        <div className="text-xs text-slate-600 bg-blue-50 border border-blue-100 rounded-lg p-3">
                            <span className="font-bold">Preview persoane: </span>
                            {collectPreviewPersoane()}
                        </div>
                    )}

                    <div className="flex justify-end pt-2 border-t border-slate-100">
                        <button
                            type="button"
                            onClick={saveOrderDefaults}
                            disabled={savingOrderDefaults}
                            className="px-6 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg shadow font-bold flex items-center gap-2 text-sm disabled:opacity-50"
                        >
                            <Save size={16} /> {savingOrderDefaults ? t('loading') + '...' : t('save')}
                        </button>
                    </div>
                </div>
            </div>
        )}

      </main>
    </div>
  );
}
