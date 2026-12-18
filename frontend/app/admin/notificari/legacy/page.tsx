"use client";
import React, { useState, useEffect } from 'react';
import pb from '@/lib/pocketbase';
import Sidebar from "@/components/Sidebar";
import { Save, Bell, Play, XCircle, Users, FileText, Copy, Plus, ChevronDown } from 'lucide-react';
import { usePermissions } from "@/hooks/usePermissions";
import { useLanguage } from "@/context/LanguageContext";
import { NOTIFICATION_SLUGS, type RecipientsType } from '@/lib/notifications';

const RECIPIENTS_KEYS: { value: RecipientsType; labelKey: string }[] = [
    { value: 'agent', labelKey: 'notif_recipient_agent' },
    { value: 'operators', labelKey: 'notif_recipient_operators' },
    { value: 'agent_si_operators', labelKey: 'notif_recipient_agent_operators' },
    { value: 'admins', labelKey: 'notif_recipient_admins' },
    { value: 'persoane_comanda', labelKey: 'notif_recipient_order_people' },
    { value: 'persoane_comanda_cu_aprovizionare', labelKey: 'notif_recipient_order_people_aprov' },
    { value: 'toti_userii', labelKey: 'notif_recipient_all_users' },
];

const CATEGORY_KEYS: Record<string, string> = {
    comenzi: 'notif_cat_orders',
    gantt: 'notif_cat_gantt',
    operator: 'notif_cat_operator',
};

export default function ConfigurareNotificari() {
    const { t } = useLanguage();
    const { can } = usePermissions();
    const [rules, setRules] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [testModalOpen, setTestModalOpen] = useState(false);
    const [selectedRuleForTest, setSelectedRuleForTest] = useState<any>(null);
    const [usersList, setUsersList] = useState<any[]>([]);
    const [testUserId, setTestUserId] = useState("");
    const [testResult, setTestResult] = useState("");
    const [importing, setImporting] = useState(false);
    const [importResult, setImportResult] = useState<string | null>(null);

    const [statusRules, setStatusRules] = useState<any[]>([]);
    const [statusesList, setStatusesList] = useState<any[]>([]);
    const [statusRuleModal, setStatusRuleModal] = useState<any>(null);
    const [statusRuleForm, setStatusRuleForm] = useState<{ label: string; status_slugs: string[]; user_ids: string[]; template: string; active: boolean }>({ label: '', status_slugs: [], user_ids: [], template: 'Comandă {titlu} – status: {status}', active: true });
    const [savingStatusRule, setSavingStatusRule] = useState(false);
    const [statusDropdownOpen, setStatusDropdownOpen] = useState(false);
    const [usersDropdownOpen, setUsersDropdownOpen] = useState(false);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        try {
            const [rData, uData, statusRulesData, statusesData] = await Promise.all([
                pb.collection('notification_rules').getFullList({ sort: 'category,slug' }),
                pb.collection('users').getFullList({ sort: 'nume_complet' }),
                pb.collection('status_notification_rules').getFullList({ sort: 'label' }).catch((e) => { console.error('[status_notification_rules] load', e); return []; }),
                pb.collection('workflow_statuses').getFullList({ sort: 'ordine' }).catch(() => [])
            ]);
            setRules(rData as any[]);
            setUsersList(uData as any[]);
            setStatusRules((statusRulesData as any[])?.length ? (statusRulesData as any[]) : []);
            setStatusesList((statusesData as any[])?.length ? (statusesData as any[]) : []);
            if ((uData as any[]).length > 0) setTestUserId((uData as any[])[0].id);
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    const handleToggle = async (id: string, currentVal: boolean) => {
        setRules(prev => prev.map(r => r.id === id ? { ...r, active: !currentVal } : r));
        try {
            await pb.collection('notification_rules').update(id, { active: !currentVal });
        } catch (e) {
            alert(t('admin_notif_save_error'));
            loadData();
        }
    };

    const handleTemplateChange = (id: string, val: string) => {
        setRules(prev => prev.map(r => r.id === id ? { ...r, template: val, isDirty: true } : r));
    };

    const handleRecipientsChange = (id: string, val: RecipientsType) => {
        setRules(prev => prev.map(r => r.id === id ? { ...r, recipients: val, isDirty: true } : r));
    };

    const handleRecipientsConfigChange = (id: string, key: string, checked: boolean) => {
        setRules(prev => prev.map(r => {
            if (r.id !== id) return r;
            const config = r.recipients_config || {};
            return { ...r, recipients_config: { ...config, [key]: checked }, isDirty: true };
        }));
    };

    const handleCustomUsersChange = (id: string, userIds: string[]) => {
        setRules(prev => prev.map(r => {
            if (r.id !== id) return r;
            const config = r.recipients_config || {};
            return { ...r, recipients_config: { ...config, custom_users: userIds }, isDirty: true };
        }));
    };

    const saveRule = async (rule: any) => {
        setSaving(true);
        try {
            const payload: any = { template: rule.template };
            if (rule.recipients !== undefined) payload.recipients = rule.recipients;
            if (rule.recipients_config !== undefined) payload.recipients_config = rule.recipients_config;
            await pb.collection('notification_rules').update(rule.id, payload);
            setRules(prev => prev.map(r => r.id === rule.id ? { ...r, isDirty: false } : r));
        } catch (e) {
            alert(t('notif_error_save_recipients'));
        } finally {
            setSaving(false);
        }
    };

    const openTestModal = (rule: any) => {
        setSelectedRuleForTest(rule);
        setTestResult("");
        setTestModalOpen(true);
    };

    const runTest = async () => {
        if (!selectedRuleForTest || !testUserId) return;
        try {
            const dummyPayload: Record<string, string> = {
                titlu: "[TEST TITLU]",
                client: "[TEST CLIENT]",
                status: "[STATUS]",
                prioritate: "[PRIORITATE]",
                utilaj: "[UTILAJ]",
                operator: "[OPERATOR]",
                operatiune: "[OPERATIUNE]",
                mesaj: "[MESAJ TEST]",
                nume_utilizator: "[USER]",
                data: new Date().toLocaleDateString('ro-RO')
            };
            let message = selectedRuleForTest.template || '';
            Object.keys(dummyPayload).forEach(key => {
                message = message.replace(new RegExp(`\\{${key}\\}`, 'g'), dummyPayload[key]);
            });
            const text = `🧪 TEST: ${message}`;
            const link = '/admin/notificari';
            await pb.collection('notificari').create({
                user_id: testUserId,
                text,
                link,
                citit: false,
                tip: 'info'
            });
            if (typeof window !== 'undefined') {
                fetch(`${window.location.origin}/api/push-send`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ notifications: [{ userId: testUserId, text, link }] }),
                }).catch(() => {});
            }
            setTestResult("✅ " + t('notif_success_sent'));
            setTimeout(() => setTestModalOpen(false), 1500);
        } catch (e: any) {
            setTestResult("❌ " + t('error_prefix') + ": " + e.message);
        }
    };

    const openStatusRuleModal = (rule?: any) => {
        if (rule) {
            setStatusRuleForm({
                label: rule.label || '',
                status_slugs: Array.isArray(rule.status_slugs) ? [...rule.status_slugs] : [],
                user_ids: Array.isArray(rule.user_ids) ? [...rule.user_ids] : [],
                template: rule.template || 'Comandă {titlu} – status: {status}',
                active: rule.active !== false
            });
            setStatusRuleModal(rule);
        } else {
            setStatusRuleForm({ label: '', status_slugs: [], user_ids: [], template: 'Comandă {titlu} – status: {status}', active: true });
            setStatusRuleModal('new');
        }
        setStatusDropdownOpen(false);
        setUsersDropdownOpen(false);
    };

    const saveStatusRule = async () => {
        if (!statusRuleForm.label.trim()) return alert(t('name_required'));
        if (statusRuleForm.status_slugs.length === 0) return alert(t('status_rule_select_status'));
        if (statusRuleForm.user_ids.length === 0) return alert(t('status_rule_select_users'));
        setSavingStatusRule(true);
        try {
            const payload = {
                label: statusRuleForm.label.trim(),
                status_slugs: statusRuleForm.status_slugs,
                user_ids: statusRuleForm.user_ids,
                template: statusRuleForm.template || 'Comandă {titlu} – status: {status}',
                active: statusRuleForm.active
            };
            if (statusRuleModal && statusRuleModal !== 'new' && statusRuleModal.id) {
                await pb.collection('status_notification_rules').update(statusRuleModal.id, payload);
            } else {
                await pb.collection('status_notification_rules').create(payload);
            }
            await loadData();
            setStatusRuleModal(null);
        } catch (e: any) {
            alert(t('admin_notif_save_error') + (e?.message ? ': ' + e.message : ''));
        } finally {
            setSavingStatusRule(false);
        }
    };

    const deleteStatusRule = async (id: string) => {
        if (!confirm(t('status_rule_delete_confirm'))) return;
        try {
            await pb.collection('status_notification_rules').delete(id);
            await loadData();
        } catch (e: any) {
            alert(t('admin_notif_save_error'));
        }
    };

    const cloneStatusRule = async (rule: any) => {
        try {
            await pb.collection('status_notification_rules').create({
                label: (t('status_rule_clone_prefix') || 'Copia: ') + (rule.label || ''),
                status_slugs: Array.isArray(rule.status_slugs) ? [...rule.status_slugs] : [],
                user_ids: Array.isArray(rule.user_ids) ? [...rule.user_ids] : [],
                template: rule.template || 'Comandă {titlu} – status: {status}',
                active: true
            });
            await loadData();
        } catch (e: any) {
            alert(t('admin_notif_save_error'));
        }
    };

    const toggleStatusRuleActive = async (rule: any) => {
        try {
            await pb.collection('status_notification_rules').update(rule.id, { active: !rule.active });
            setStatusRules(prev => prev.map(r => r.id === rule.id ? { ...r, active: !rule.active } : r));
        } catch (e) {
            alert(t('admin_notif_save_error'));
        }
    };

    const groupedRules = rules.reduce((acc: any, rule) => {
        if (!acc[rule.category]) acc[rule.category] = [];
        acc[rule.category].push(rule);
        return acc;
    }, {});

    const definedSlugs = new Set(rules.map((r: any) => r.slug));
    const missingSlugs = Object.entries(NOTIFICATION_SLUGS).filter(([slug]) => !definedSlugs.has(slug));

    const handleImportMissing = async () => {
        setImporting(true);
        setImportResult(null);
        try {
            const res = await fetch('/notification_rules_seed.json');
            if (!res.ok) throw new Error('notification_rules_seed.json not found');
            const seed: any[] = await res.json();
            let created = 0;
            const safeRecipients = ['agent', 'operators', 'admins', 'agent_si_operators', 'persoane_comanda', 'persoane_comanda_cu_aprovizionare', 'toti_userii'];
            for (const item of seed) {
                if (definedSlugs.has(item.slug)) continue;
                const payload: any = {
                    slug: item.slug,
                    category: item.category,
                    label: item.label,
                    template: item.template || '',
                    placeholders: item.placeholders || '',
                    active: item.active !== false
                };
                if (item.recipients) {
                    payload.recipients = safeRecipients.includes(item.recipients) ? item.recipients : 'agent_si_operators';
                }
                await pb.collection('notification_rules').create(payload);
                created++;
            }
            setImportResult(created > 0 ? `✅ ${created} rules created. Reload page.` : 'No new rules to import.');
            if (created > 0) loadData();
        } catch (e: any) {
            setImportResult('❌ ' + t('error_prefix') + ': ' + (e.message || String(e)));
        } finally {
            setImporting(false);
        }
    };

    if (can('zona_admin') === 'none') {
        return (
            <div className="flex min-h-screen bg-slate-50">
                <Sidebar />
                <main className="ml-64 p-10 text-red-600 font-bold">{t('access_denied_short')}</main>
            </div>
        );
    }

    return (
        <div className="flex min-h-screen bg-slate-50">
            <Sidebar />
            <main className="w-full md:ml-64 p-4 md:p-8 pt-20">
                <div className="max-w-4xl mx-auto">
                    <div className="flex items-center gap-3 mb-6">
                        <div className="bg-blue-600 p-3 rounded-xl text-white shadow-lg">
                            <Bell size={24} />
                        </div>
                        <div>
                            <h1 className="text-2xl font-bold text-slate-800">{t('admin_notif_title')}</h1>
                            <p className="text-slate-500 text-sm">{t('notif_config_subtitle')}</p>
                        </div>
                    </div>

                    {missingSlugs.length > 0 && (
                        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-6">
                            <p className="text-sm font-bold text-amber-800 mb-2">📋 {t('notif_rules_missing')}</p>
                            <p className="text-xs text-amber-700 mb-2">{t('notif_import_hint')} <code className="bg-amber-100 px-1 rounded">public/notification_rules_seed.json</code></p>
                            <ul className="text-xs font-mono text-amber-800 space-y-1 mb-3">
                                {missingSlugs.slice(0, 8).map(([slug]) => (
                                    <li key={slug}>{slug}</li>
                                ))}
                                {missingSlugs.length > 8 && <li>... +{missingSlugs.length - 8}</li>}
                            </ul>
                            <button
                                type="button"
                                onClick={handleImportMissing}
                                disabled={importing}
                                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold rounded-lg text-sm transition flex items-center gap-2"
                            >
                                {importing ? t('notif_importing') : t('notif_import_btn')}
                            </button>
                            {importResult && (
                                <p className={`mt-2 text-sm font-medium ${importResult.startsWith('✅') ? 'text-green-700' : importResult.startsWith('❌') ? 'text-red-700' : 'text-slate-600'}`}>
                                    {importResult}
                                </p>
                            )}
                        </div>
                    )}

                    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden mb-8">
                        <div className="bg-indigo-50 px-6 py-3 border-b border-slate-200 flex items-center justify-between">
                            <span className="font-bold text-indigo-800 uppercase text-sm tracking-wider">{t('status_notif_rules_title')}</span>
                            <button type="button" onClick={() => openStatusRuleModal()} className="px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-sm font-bold flex items-center gap-1 hover:bg-indigo-700">
                                <Plus size={14} /> {t('status_rule_add')}
                            </button>
                        </div>
                        <div className="divide-y divide-slate-100">
                            {statusRules.length === 0 ? (
                                <div className="p-6 text-slate-500 text-sm">{t('status_rule_empty')}</div>
                            ) : (
                                statusRules.map((rule: any) => (
                                    <div key={rule.id} className="p-6 hover:bg-slate-50/50">
                                        <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
                                            <div className="flex items-center gap-3">
                                                <label className="relative inline-flex items-center cursor-pointer">
                                                    <input type="checkbox" checked={!!rule.active} onChange={() => toggleStatusRuleActive(rule)} className="sr-only peer" />
                                                    <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-500"></div>
                                                </label>
                                                <h3 className="font-bold text-slate-800">{rule.label || t('status_rule_unnamed')}</h3>
                                            </div>
                                            <div className="flex gap-2">
                                                <button type="button" onClick={() => openStatusRuleModal(rule)} className="px-2 py-1 text-xs font-bold text-slate-600 border border-slate-300 rounded hover:bg-white">{t('edit')}</button>
                                                <button type="button" onClick={() => cloneStatusRule(rule)} className="px-2 py-1 text-xs font-bold text-indigo-600 border border-indigo-200 rounded hover:bg-indigo-50 flex items-center gap-1"><Copy size={12} /> {t('status_rule_clone')}</button>
                                                <button type="button" onClick={() => deleteStatusRule(rule.id)} className="px-2 py-1 text-xs font-bold text-red-600 border border-red-200 rounded hover:bg-red-50">{t('delete')}</button>
                                            </div>
                                        </div>
                                        <div className="flex flex-wrap gap-2 text-xs">
                                            <span className="text-slate-500 font-bold uppercase">{t('status')}:</span>
                                            {(Array.isArray(rule.status_slugs) ? rule.status_slugs : []).map((slug: string) => {
                                                const s = statusesList.find((x: any) => x.slug === slug);
                                                return <span key={slug} className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded">{s ? s.nume : slug}</span>;
                                            })}
                                            <span className="text-slate-400 mx-1">→</span>
                                            <span className="text-slate-500">{(Array.isArray(rule.user_ids) ? rule.user_ids : []).length} {t('admin_notif_recipients').toLowerCase()}</span>
                                        </div>
                                        {rule.template && <p className="mt-1 text-xs text-slate-500 truncate max-w-2xl">{rule.template}</p>}
                                    </div>
                                ))
                            )}
                        </div>
                    </div>

                    {loading ? (
                        <div className="text-center py-16 text-slate-500">{t('loading')}</div>
                    ) : (
                        <div className="space-y-8">
                            {Object.keys(groupedRules).sort().map((category) => (
                                <div key={category} className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                                    <div className="bg-slate-100 px-6 py-3 border-b border-slate-200 flex items-center gap-2">
                                        <span className="font-bold text-slate-700 uppercase text-sm tracking-wider">
                                            {CATEGORY_KEYS[category] ? t(CATEGORY_KEYS[category]) : category}
                                        </span>
                                    </div>
                                    <div className="divide-y divide-slate-100">
                                        {(groupedRules[category] as any[]).map((rule: any) => (
                                            <div key={rule.id} className="p-6 hover:bg-slate-50/50 transition-colors">
                                                <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between mb-3">
                                                    <div className="flex items-center gap-3">
                                                        <label className="relative inline-flex items-center cursor-pointer">
                                                            <input type="checkbox" checked={!!rule.active} onChange={() => handleToggle(rule.id, rule.active)} className="sr-only peer" />
                                                            <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-500"></div>
                                                        </label>
                                                        <div>
                                                            <h3 className="font-bold text-slate-800">{rule.label}</h3>
                                                            <code className="text-xs text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">{rule.slug}</code>
                                                        </div>
                                                    </div>
                                                    <div className="flex gap-2 flex-wrap">
                                                        <button type="button" onClick={() => openTestModal(rule)} className="px-3 py-1.5 text-xs font-bold text-slate-600 border border-slate-300 rounded-lg hover:bg-white flex items-center gap-1">
                                                            <Play size={12} /> {t('notif_test')}
                                                        </button>
                                                        {rule.isDirty && (
                                                            <button type="button" onClick={() => saveRule(rule)} disabled={saving} className="px-3 py-1.5 text-xs font-bold text-white bg-blue-600 rounded-lg hover:bg-blue-700 flex items-center gap-1 shadow-sm">
                                                                <Save size={12} /> {t('save')}
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>

                                                <div className="mb-3">
                                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-2 flex items-center gap-1">
                                                        <Users size={12} /> {t('admin_notif_recipients')}
                                                    </label>
                                                    
                                                    <div className="grid grid-cols-2 md:grid-cols-3 gap-2 mb-2">
                                                        <label className="flex items-center gap-2 p-2 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer">
                                                            <input 
                                                                type="checkbox" 
                                                                checked={rule.recipients_config?.agent || false}
                                                                onChange={(e) => handleRecipientsConfigChange(rule.id, 'agent', e.target.checked)}
                                                                className="accent-blue-600"
                                                            />
                                                            <span className="text-sm">Agent</span>
                                                        </label>
                                                        
                                                        <label className="flex items-center gap-2 p-2 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer">
                                                            <input 
                                                                type="checkbox" 
                                                                checked={rule.recipients_config?.operators || false}
                                                                onChange={(e) => handleRecipientsConfigChange(rule.id, 'operators', e.target.checked)}
                                                                className="accent-blue-600"
                                                            />
                                                            <span className="text-sm">Operatori</span>
                                                        </label>
                                                        
                                                        <label className="flex items-center gap-2 p-2 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer">
                                                            <input 
                                                                type="checkbox" 
                                                                checked={rule.recipients_config?.aprovizionare || false}
                                                                onChange={(e) => handleRecipientsConfigChange(rule.id, 'aprovizionare', e.target.checked)}
                                                                className="accent-blue-600"
                                                            />
                                                            <span className="text-sm">Aprovizionare</span>
                                                        </label>
                                                        
                                                        <label className="flex items-center gap-2 p-2 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer">
                                                            <input 
                                                                type="checkbox" 
                                                                checked={rule.recipients_config?.admins || false}
                                                                onChange={(e) => handleRecipientsConfigChange(rule.id, 'admins', e.target.checked)}
                                                                className="accent-blue-600"
                                                            />
                                                            <span className="text-sm">Admins</span>
                                                        </label>
                                                        
                                                        <label className="flex items-center gap-2 p-2 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer">
                                                            <input 
                                                                type="checkbox" 
                                                                checked={rule.recipients_config?.toti_userii || false}
                                                                onChange={(e) => handleRecipientsConfigChange(rule.id, 'toti_userii', e.target.checked)}
                                                                className="accent-blue-600"
                                                            />
                                                            <span className="text-sm">Toți userii</span>
                                                        </label>
                                                        
                                                        <label className="flex items-center gap-2 p-2 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer">
                                                            <input 
                                                                type="checkbox" 
                                                                checked={rule.recipients_config?.toti_din_comanda || false}
                                                                onChange={(e) => handleRecipientsConfigChange(rule.id, 'toti_din_comanda', e.target.checked)}
                                                                className="accent-blue-600"
                                                            />
                                                            <span className="text-sm">Toți din comandă</span>
                                                        </label>
                                                    </div>
                                                    
                                                    {/* Custom users multi-select */}
                                                    <div className="mt-2">
                                                        <label className="block text-xs text-slate-500 mb-1">Useri specifici (opțional)</label>
                                                        <select
                                                            multiple
                                                            value={rule.recipients_config?.custom_users || []}
                                                            onChange={(e) => {
                                                                const selected = Array.from(e.target.selectedOptions, option => option.value);
                                                                handleCustomUsersChange(rule.id, selected);
                                                            }}
                                                            className="shape-card w-full border border-slate-200 p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-blue-500"
                                                            size={3}
                                                        >
                                                            {usersList.map((u: any) => (
                                                                <option key={u.id} value={u.id}>
                                                                    {u.nume_complet || u.email || u.id}
                                                                </option>
                                                            ))}
                                                        </select>
                                                        <p className="text-[10px] text-slate-400 mt-1">Ține CTRL/CMD pentru selecție multiplă</p>
                                                    </div>
                                                </div>

                                                <div>
                                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1 flex items-center gap-1">
                                                        <FileText size={12} /> {t('notif_template_message')}
                                                    </label>
                                                    <textarea
                                                        value={rule.template || ''}
                                                        onChange={(e) => handleTemplateChange(rule.id, e.target.value)}
                                                        className={`w-full border rounded-lg p-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors ${!rule.active ? 'opacity-50 bg-slate-50' : 'bg-white border-slate-300'}`}
                                                        rows={2}
                                                        disabled={!rule.active}
                                                    />
                                                    <p className="mt-1 text-[10px] text-slate-400">
                                                        {t('notif_variables')} <span className="font-mono text-blue-600">{rule.placeholders || '-'}</span>
                                                    </p>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {testModalOpen && selectedRuleForTest && (
                    <div className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4">
                        <div className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden">
                            <div className="p-4 border-b bg-slate-50 flex justify-between items-center">
                                <h3 className="font-bold text-slate-800 flex items-center gap-2">🧪 {t('notif_test_modal_title')}</h3>
                                <button type="button" onClick={() => setTestModalOpen(false)} className="text-slate-400 hover:text-red-500"><XCircle size={20} /></button>
                            </div>
                            <div className="p-6 space-y-4">
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">{t('notif_scenario')}</label>
                                    <div className="p-2 bg-slate-100 rounded text-sm font-bold text-slate-700">{selectedRuleForTest.label}</div>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">{t('notif_test_recipient')}</label>
                                    <select value={testUserId} onChange={e => setTestUserId(e.target.value)} className="w-full border p-2 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
                                        {usersList.map((u: any) => (
                                            <option key={u.id} value={u.id}>{u.nume_complet || u.email || u.id}</option>
                                        ))}
                                    </select>
                                </div>
                                {testResult && (
                                    <div className={`p-2 rounded-lg text-xs font-bold text-center ${testResult.includes('Succes') ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                                        {testResult}
                                    </div>
                                )}
                                <button type="button" onClick={runTest} className="w-full bg-blue-600 hover:bg-blue-700 text-white py-2.5 rounded-lg font-bold flex items-center justify-center gap-2">
                                    <Play size={16} /> {t('notif_send_test')}
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {statusRuleModal !== null && (
                    <div className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4" onClick={() => setStatusRuleModal(null)}>
                        <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden" onClick={e => e.stopPropagation()}>
                            <div className="p-4 border-b bg-indigo-50 flex justify-between items-center">
                                <h3 className="font-bold text-slate-800">{statusRuleModal === 'new' ? t('status_rule_add') : t('edit')} – {t('status_notif_rules_title')}</h3>
                                <button type="button" onClick={() => setStatusRuleModal(null)} className="text-slate-400 hover:text-red-500"><XCircle size={20} /></button>
                            </div>
                            <div className="p-6 space-y-4">
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">{t('name')}</label>
                                    <input type="text" value={statusRuleForm.label} onChange={e => setStatusRuleForm(prev => ({ ...prev, label: e.target.value }))} className="w-full border border-slate-200 rounded-lg p-2 text-sm" placeholder={t('status_rule_label_placeholder')} />
                                </div>
                                <div className="relative">
                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">{t('status')} ({t('status_rule_select_many')})</label>
                                    <button type="button" onClick={() => { setStatusDropdownOpen(!statusDropdownOpen); setUsersDropdownOpen(false); }} className="w-full border border-slate-200 rounded-lg p-2 text-sm text-left bg-white flex items-center justify-between">
                                        <span className="text-slate-600">{(statusRuleForm.status_slugs.length ? statusRuleForm.status_slugs.map(slug => statusesList.find((x: any) => x.slug === slug)?.nume || slug).join(', ') : t('status_rule_choose_status'))}</span>
                                        <ChevronDown size={16} className="text-slate-400" />
                                    </button>
                                    {statusDropdownOpen && (
                                        <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg z-20 max-h-48 overflow-y-auto p-2">
                                            {statusesList.map((s: any) => (
                                                <label key={s.id} className="flex items-center gap-2 p-2 hover:bg-slate-50 rounded cursor-pointer">
                                                    <input type="checkbox" checked={statusRuleForm.status_slugs.includes(s.slug)} onChange={e => {
                                                        const next = e.target.checked ? [...statusRuleForm.status_slugs, s.slug] : statusRuleForm.status_slugs.filter((x: string) => x !== s.slug);
                                                        setStatusRuleForm(prev => ({ ...prev, status_slugs: next }));
                                                    }} className="accent-indigo-600" />
                                                    <span className="text-sm">{s.nume}</span>
                                                </label>
                                            ))}
                                        </div>
                                    )}
                                </div>
                                <div className="relative">
                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">{t('admin_notif_recipients')} ({t('status_rule_select_many')})</label>
                                    <button type="button" onClick={() => { setUsersDropdownOpen(!usersDropdownOpen); setStatusDropdownOpen(false); }} className="shape-card w-full border border-slate-200 p-2 text-sm text-left bg-white flex items-center justify-between">
                                        <span className="text-slate-600">{(statusRuleForm.user_ids.length ? statusRuleForm.user_ids.length + ' ' + t('users') : t('status_rule_choose_users'))}</span>
                                        <ChevronDown size={16} className="text-slate-400" />
                                    </button>
                                    {usersDropdownOpen && (
                                        <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg z-20 max-h-48 overflow-y-auto p-2">
                                            {usersList.map((u: any) => (
                                                <label key={u.id} className="flex items-center gap-2 p-2 hover:bg-slate-50 rounded cursor-pointer">
                                                    <input type="checkbox" checked={statusRuleForm.user_ids.includes(u.id)} onChange={e => {
                                                        const next = e.target.checked ? [...statusRuleForm.user_ids, u.id] : statusRuleForm.user_ids.filter((x: string) => x !== u.id);
                                                        setStatusRuleForm(prev => ({ ...prev, user_ids: next }));
                                                    }} className="accent-indigo-600" />
                                                    <span className="text-sm">{u.nume_complet || u.email || u.id}</span>
                                                </label>
                                            ))}
                                        </div>
                                    )}
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">{t('notif_template_message')}</label>
                                    <textarea value={statusRuleForm.template} onChange={e => setStatusRuleForm(prev => ({ ...prev, template: e.target.value }))} className="w-full border border-slate-200 rounded-lg p-2 text-sm" rows={2} />
                                    <p className="text-[10px] text-slate-400 mt-1">{t('notif_variables')} titlu, client, status</p>
                                </div>
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input type="checkbox" checked={statusRuleForm.active} onChange={e => setStatusRuleForm(prev => ({ ...prev, active: e.target.checked }))} className="accent-indigo-600" />
                                    <span className="text-sm font-medium">{t('active')}</span>
                                </label>
                                <div className="flex gap-2 pt-2">
                                    <button type="button" onClick={saveStatusRule} disabled={savingStatusRule} className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white py-2 rounded-lg font-bold text-sm flex items-center justify-center gap-2">
                                        <Save size={16} /> {savingStatusRule ? '...' : t('save')}
                                    </button>
                                    <button type="button" onClick={() => setStatusRuleModal(null)} className="px-4 py-2 border border-slate-300 rounded-lg text-slate-600 font-medium">{t('cancel')}</button>
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </main>
        </div>
    );
}
