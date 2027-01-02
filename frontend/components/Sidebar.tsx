"use client";
import { trSelector } from '@/lib/limba/motor';
import { useNotificationPermission, refreshNotificationPermission } from "@/hooks/useNotificationPermission";
import { useNotificationCenter } from './NotificationCenterProvider';
import NotificationCenterBell from './NotificationCenterBell';
import { useAppFeature } from '@/context/AppFeaturesProvider';
import { allowAppNavigation } from '@/lib/saveFeedback';
import { useState, useEffect, useLayoutEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import pb from '@/lib/pocketbase';
import { usePermissions } from "@/hooks/usePermissions";
import { useLanguage } from "@/context/LanguageContext";
import { useOperatorChatUnread } from "@/hooks/useOperatorChatUnread";
import { accesNav, NAV_ITEMS } from "@/lib/uiCustomization";
import { useUiCustomization } from "@/context/UiCustomizationProvider";
import { machineAlertInfo } from "@/lib/machineAlerts";
import { Settings, UserCheck, UserRound, Wrench, LogOut, X, ArrowDown, ArrowUp, BookOpen } from "lucide-react";
import SidebarRail from "./SidebarRail";
import { doarHala } from "./GardaHala";
import { useIdentitate } from "@/hooks/useIdentitate";
import { sidebarLayoutStyles } from '@/lib/sidebarLayout';
import { accountMenuPosition } from '@/lib/accountMenu';

const getOrderIdFromLink = (link: string) => {
    if (!link || !link.includes('/comenzi/')) return null;
    const parts = link.split('/comenzi/');
    return parts[1].split('/')[0];
};

export default function Sidebar({ onToggle }: { onToggle?: (isOpen: boolean) => void }) {
  const notificationCenter = useNotificationCenter();
  const pathname = usePathname();
  const router = useRouter();
  const [userModel, setUserModel] = useState<typeof pb.authStore.record>(pb.authStore.model);
  
  const [isOpen, setIsOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const menuPanel = useRef<HTMLElement>(null);
  const toggleSidebar = () => setIsOpen(open => !open);
  const closeOnMobile = () => setIsOpen(false);
  useLayoutEffect(() => {
    if (!isOpen || !menuPanel.current) return;
    const panel = menuPanel.current;
    const reposition = () => {
      const trigger = menuButton.current?.getClientRects().length ? menuButton.current : Array.from(document.querySelectorAll<HTMLButtonElement>('[data-sidebar-account]')).find(button => button.getClientRects().length > 0);
      if (trigger) menuButton.current = trigger;
      const viewport = window.visualViewport;
      const bounds = { left: viewport?.offsetLeft || 0, top: viewport?.offsetTop || 0, width: viewport?.width || innerWidth, height: viewport?.height || innerHeight };
      const anchor = trigger?.getBoundingClientRect() || { left: bounds.left, right: bounds.left + 36, bottom: bounds.top + bounds.height - 12 };
      const position = accountMenuPosition(anchor, bounds, panel.scrollHeight);
      Object.assign(panel.style, { left: `${position.left}px`, top: `${position.top}px`, width: `${position.width}px`, maxHeight: `${position.maxHeight}px`, bottom: 'auto' });
    };
    const inMenu = (target: EventTarget | null) => target instanceof Node && (panel.contains(target) || menuButton.current?.contains(target) || document.querySelector(trSelector('[aria-label="Centrul de notificări"]'))?.contains(target));
    const outside = (event: Event) => { if (!inMenu(event.target)) setIsOpen(false); };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault(); event.stopPropagation(); setIsOpen(false); menuButton.current?.focus();
    };
    reposition();
    panel.querySelector<HTMLButtonElement>('[data-sidebar-close]')?.focus();
    const observer = new ResizeObserver(reposition); observer.observe(panel);
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    window.addEventListener('resize', reposition);
    window.visualViewport?.addEventListener('resize', reposition);
    window.visualViewport?.addEventListener('scroll', reposition);
    return () => {
      observer.disconnect(); document.removeEventListener('pointerdown', outside, true); document.removeEventListener('focusin', outside); document.removeEventListener('keydown', escape);
      window.removeEventListener('resize', reposition); window.visualViewport?.removeEventListener('resize', reposition); window.visualViewport?.removeEventListener('scroll', reposition);
    };
  }, [isOpen]);

  const { preferences } = useUiCustomization();
  
  const { can, loading: permLoading } = usePermissions();
  const sidebarStorageScope = String(userModel?.id || 'anonymous');
  const { unreadUtilaje } = useOperatorChatUnread();
  const firma = useIdentitate();
  const permStatus = useNotificationPermission();

  useEffect(() => {
      const toggle = () => toggleSidebar();
      window.addEventListener('app-sidebar-toggle', toggle);
      return () => window.removeEventListener('app-sidebar-toggle', toggle);
  }, [isOpen]); 

  // The rail has a fixed footprint; opening the account menu never resizes pages.
  useEffect(() => { onToggle?.(false); }, [onToggle]);
  

  type Notice = { id: string; link: string; created: string; text: string; citit: boolean };
  const [notificari, setNotificari] = useState<Notice[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showHistory, setShowHistory] = useState(false); 
  const [ordersMeta, setOrdersMeta] = useState<Record<string, string>>({});
  const ordersMetaRef = useRef(ordersMeta);
  useEffect(() => { ordersMetaRef.current = ordersMeta; }, [ordersMeta]);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [pushTestLoading, setPushTestLoading] = useState(false);

  useEffect(() => { const unsubscribe = pb.authStore.onChange((token, model) => setUserModel(model)); return () => { unsubscribe(); }; }, []);

  const noticeVersion = useRef(0);
  useEffect(() => {
    noticeVersion.current++;
    setNotificari([]);
    setOrdersMeta({});
    setExpandedGroups({});
  }, [userModel?.id]);
  const fetchNotificari = useCallback(() => {
        if (!notificationCenter.loaded || notificationCenter.enabled) return;
        const userId = userModel?.id;
        if (!userId) return;
        const version = ++noticeVersion.current;
        const outdated = () => version !== noticeVersion.current || userId !== pb.authStore.model?.id;
        const filter = showHistory ? `user_id="${userId}"` : `user_id="${userId}" && citit=false`;
        pb.autoCancellation(false);
        return pb.collection('notificari').getList<Notice>(1, 50, { filter, sort: '-created', requestKey: null }).then(async res => {
            if (outdated()) return;
            const nextNotifications = res.items.filter((item) => !machineAlertInfo(item.link));
            setNotificari(previous => JSON.stringify(previous) === JSON.stringify(nextNotifications) ? previous : nextNotifications);
            const idsToFetch = new Set<string>();
            res.items.forEach(n => {
                const id = getOrderIdFromLink(n.link);
                if (id && !ordersMetaRef.current[id]) idsToFetch.add(id);
            });
            if (idsToFetch.size > 0) {
                const filterExpr = Array.from(idsToFetch).map(id => pb.filter('id={:id}', { id })).join(' || ');
                const records = await pb.collection('comenzi').getFullList({ filter: filterExpr, fields: 'id,ibee_id,numar,client,titlu', requestKey: null });
                if (outdated()) return;
                setOrdersMeta(prev => {
                    const newState = { ...prev };
                    records.forEach(r => { newState[r.id] = `${r.ibee_id ? '[IBEE]' : '[COT]'} ${r.client} - ${r.titlu}`; });
                    return newState;
                });
            }
        }).catch(e => console.error("Fetch notif error:", e));
  }, [notificationCenter.loaded, notificationCenter.enabled, userModel?.id, showHistory]);

  useEffect(() => {
    if (!notificationCenter.loaded || notificationCenter.enabled || notificationCenter.error) return;
    fetchNotificari();
    const focused = () => { if (document.visibilityState === 'visible') void fetchNotificari(); };
    const interval = setInterval(focused, 5000);
    window.addEventListener('focus', focused);
    return () => { clearInterval(interval); window.removeEventListener('focus', focused); };
  }, [fetchNotificari, notificationCenter.loaded, notificationCenter.enabled, notificationCenter.error]);

  const handleRequestPermission = async () => {
      if (!("Notification" in window)) return alert(t('browser_no_support'));
      const res = await Notification.requestPermission();
      refreshNotificationPermission();
      if (res === 'granted') new Notification(t('notifications_active'), { body: "Vei primi alerte aici." });
  };
  const markAsRead = async (id: string, e?: React.MouseEvent) => {
      if(e) e.stopPropagation();
      setNotificari(prev => prev.map(n => n.id === id ? { ...n, citit: true } : n));
      if (!showHistory) {
          setNotificari(prev => prev.filter(n => n.id !== id));
      }
      try { await pb.collection('notificari').update(id, { citit: true }); } catch (err) {
          console.warn("Marcarea notificării a eșuat.", err);
          void fetchNotificari();
      }
  };
  const markAllRead = async () => {
      if (!userModel?.id || !notificari.length) return;
      if (!confirm(t('confirm_mark_all_read'))) return;
      setNotificari([]);
      try {
          const unread = await pb.collection('notificari').getFullList({ filter: `user_id="${userModel.id}" && citit=false`, requestKey: null });
          await Promise.all(unread.filter(n => !machineAlertInfo(n.link)).map(n => pb.collection('notificari').update(n.id, { citit: true })));
      } catch (e) { console.error(e); }
      finally { void fetchNotificari(); }
  };
  const deleteAllHistory = async () => {
      if(!userModel?.id || !confirm(t('confirm_delete_history'))) return;
      setNotificari([]); 
      try {
          const all = await pb.collection('notificari').getFullList({ filter: `user_id="${userModel.id}"`, requestKey: null });
          await Promise.all(all.filter(n => !machineAlertInfo(n.link)).map(n => pb.collection('notificari').delete(n.id)));
          alert(t('history_cleared'));

      } catch(e) { console.error(e); alert(t('error_delete')); }
      finally { void fetchNotificari(); }
  };
  const handleLinkClick = (link: string, id: string) => {
      if (link && !allowAppNavigation()) return;
      if(link) router.push(link);
      markAsRead(id);
      setShowNotifications(false);
  };
  const handleLogout = () => { if (!allowAppNavigation()) return; pb.authStore.clear(); document.cookie = "pb_auth=; Max-Age=0"; router.push("/login"); };
  const toggleGroup = (linkKey: string) => { setExpandedGroups(prev => ({ ...prev, [linkKey]: !prev[linkKey] })); };
  const { locale, setLocale, t } = useLanguage();
  const roles: unknown = userModel?.roluri;
  const isAdmin = Array.isArray(roles) ? roles.includes("admin") : roles === "admin";
  const adminVisible = !!(isAdmin && can('zona_admin') !== 'none') || can('pontaj_admin') !== 'none';
  // Personalul de hală lucrează numai în Mod Hală și în ecranele deschise din el; restul legăturilor l-ar întoarce din drum.
  const hala = doarHala(userModel?.roluri);
  const visibleItems = preferences.order.flatMap(id => {
    const item = NAV_ITEMS.find(entry => entry.id === id);
    if (!item || preferences.hidden.includes(id) || !accesNav(item, can) || hala && item.id !== 'hall' && item.id !== 'operator') return [];
    return [item];
  });
  const translation: Record<string,string> = { dashboard:'nav_dashboard',pontaj:'nav_pontaj',orders:'nav_orders',calendar:'nav_calendar',warehouse:'nav_magazie',clients:'nav_clients',operator:'nav_operator',hall:'home_option_hala' };
  const itemLabel = (item: (typeof NAV_ITEMS)[number]) => translation[item.id] ? t(translation[item.id]) : item.label;
  const groupedNotifications = notificari.reduce<Record<string, Notice[]>>((groups, notif) => {
      const key = notif.link || 'general'; 
      if (!groups[key]) groups[key] = []; 
      groups[key].push(notif); 
      return groups;
  }, Object.create(null));
  const sortedGroupKeys = Object.keys(groupedNotifications).sort((a, b) => new Date(groupedNotifications[b][0].created).getTime() - new Date(groupedNotifications[a][0].created).getTime());
  const expandAll = () => setExpandedGroups({});
  const collapseAll = () => {
      const allClosed: Record<string, boolean> = {};
      sortedGroupKeys.forEach(key => allClosed[key] = false);
      setExpandedGroups(allClosed);
  };

  if (permLoading) return null;

  return (
    <>
      <SidebarRail firma={firma?.firma} sigla={firma?.sigla} items={visibleItems} pathname={pathname} label={itemLabel} admin={adminVisible} unread={unreadUtilaje.length} hidden={false} onNavigate={closeOnMobile} scope={sidebarStorageScope} doarHala={hala} accountOpen={isOpen} onAccount={event => { menuButton.current = event.currentTarget; toggleSidebar(); }}/>
      <button type="button" aria-label="Cont și meniu" aria-expanded={isOpen} aria-controls="app-account-menu" onClick={event => { menuButton.current = event.currentTarget; toggleSidebar(); }} className="ui-mobile-account" data-sidebar-account><UserRound size={18}/></button>
      <style>{sidebarLayoutStyles(preferences.sidebarScale)}</style>
      <section ref={menuPanel} id="app-account-menu" role={isOpen ? 'dialog' : undefined} aria-label="Cont și preferințe" hidden={!isOpen} className="ui-account-menu">
        <header className="flex items-start gap-2 border-b border-slate-100 p-3">
          <span className="rounded-lg bg-indigo-50 p-2 text-indigo-600"><UserRound size={18}/></span>
          <div className="min-w-0 flex-1"><p className="text-sm font-semibold text-slate-800">Cont și preferințe</p><p className="mt-1 break-all text-xs text-slate-500">{userModel?.nume_complet || userModel?.name || userModel?.email || t('guest')}</p>{(userModel?.nume_complet || userModel?.name) && <p className="mt-0.5 break-all text-[12px] text-slate-400">{userModel?.email}</p>}</div>
          <button data-sidebar-close type="button" aria-label="Închide meniul" className="shrink-0 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" onClick={() => { setIsOpen(false); menuButton.current?.focus(); }}><X size={16}/></button>
        </header>
        <div className="space-y-2 p-2">
          <div className="flex gap-1 rounded-lg bg-slate-50 p-1" aria-label="Limba aplicației">
            <button type="button" aria-pressed={locale === 'ro'} onClick={() => setLocale('ro')} className={`flex-1 px-2 py-1.5 text-xs font-medium ${locale === 'ro' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500 hover:bg-white'}`}>{t('lang_ro')}</button>
            <button type="button" aria-pressed={locale === 'en'} onClick={() => setLocale('en')} className={`flex-1 px-2 py-1.5 text-xs font-medium ${locale === 'en' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500 hover:bg-white'}`}>{t('lang_en')}</button>
          </div>
          <details className="ui-account-navigation" open><summary className="cursor-pointer px-2 py-2 text-xs font-semibold text-slate-500">Navigație</summary><nav aria-label="Navigație mobilă" className="grid grid-cols-2 gap-1">{visibleItems.map(item => <Link prefetch={false} key={item.id} href={item.path} onClick={closeOnMobile} data-sidebar-item={item.id} className="flex items-center gap-2 rounded-lg px-2 py-2 text-xs text-slate-700 hover:bg-indigo-50"><span aria-hidden="true">{item.icon}</span><span>{itemLabel(item)}</span></Link>)}</nav></details>
          <div className="flex items-center justify-between rounded-lg px-2 text-xs font-medium text-slate-600"><span>Notificări</span>{notificationCenter.enabled ? <NotificationCenterBell/> : <button type="button" aria-label="Notificări" onClick={() => { setShowNotifications(!showNotifications); setShowHistory(false); setIsOpen(false); }} className="rounded p-2 text-indigo-600">{notificari.filter(n => !n.citit).length || ''}</button>}</div>
          {unreadUtilaje.length > 0 && <details className="rounded-lg bg-amber-50 px-2 py-1 text-xs"><summary className="cursor-pointer py-1 font-medium text-amber-800">Mesaje necitite · {unreadUtilaje.length} departamente</summary><div className="flex flex-wrap gap-1 py-1">{unreadUtilaje.map(machine => <Link prefetch={false} key={machine} href={`/operator?utilaj=${encodeURIComponent(machine)}`} onClick={closeOnMobile} className="rounded border border-amber-200 bg-white px-2 py-1 text-amber-800">{machine}</Link>)}</div></details>}
          <div className="space-y-0.5 border-t border-slate-100 pt-1">
            <Link prefetch={false} href="/cont" onClick={closeOnMobile} className="flex items-center gap-2 rounded-lg px-2 py-2 text-sm text-slate-700 hover:bg-slate-50"><UserRound size={16}/>{locale==='en'?'My account':'Contul meu'}</Link>
            <Link prefetch={false} href="/ghid" onClick={closeOnMobile} className="flex items-center gap-2 rounded-lg px-2 py-2 text-sm text-slate-700 hover:bg-slate-50"><BookOpen size={16}/>Ghidul aplicației</Link>
            {adminVisible && <Link prefetch={false} href="/admin" onClick={closeOnMobile} className="flex items-center gap-2 rounded-lg px-2 py-2 text-sm text-slate-700 hover:bg-slate-50"><Settings size={16}/>Administrare</Link>}
 {(userModel?.roluri as string[] | undefined)?.some(r => ['admin','productie','vanzari','aprovizionare'].includes(r)) && <Link prefetch={false} href="/delegari" onClick={closeOnMobile} className="flex items-center gap-2 rounded-lg px-2 py-2 text-sm text-slate-700 hover:bg-slate-50"><UserCheck size={16}/>Delegări</Link>}
            {!hala && <><Link prefetch={false} href="/admin/customization" onClick={closeOnMobile} className="flex items-center gap-2 rounded-lg px-2 py-2 text-sm text-slate-700 hover:bg-slate-50"><Settings size={16}/>Personalizare</Link>
            <Link prefetch={false} href="/setup" onClick={closeOnMobile} className="flex items-center gap-2 rounded-lg px-2 py-2 text-sm text-slate-700 hover:bg-slate-50"><Wrench size={16}/>Resurse downloadabile</Link></>}
          </div>
          <button type="button" onClick={handleLogout} className="flex w-full items-center gap-2 rounded-lg border-t border-slate-100 px-2 py-2 text-sm font-medium text-red-600 hover:bg-red-50"><LogOut size={16}/>{t('logout')}</button>
        </div>
      </section>

      {/* Modal Notificari Ramane la fel */}
      {showNotifications && !notificationCenter.enabled && (
            <div className="fixed bottom-0 md:bottom-20 left-0 md:left-10 w-full md:w-96 max-h-[80vh] bg-white rounded-t-2xl md:rounded-2xl shadow-elevated border border-slate-200/80 z-[60] flex flex-col overflow-hidden transition-all duration-300">
                <div className="bg-slate-100/90 p-3 border-b border-slate-200 flex flex-col gap-2 shrink-0">
                    <div className="flex justify-between items-center">
                        <div className="flex gap-2">
                            <button onClick={() => {setShowHistory(false);}} className={`text-xs font-bold px-3 py-2 rounded-xl transition-all duration-200 ${!showHistory ? 'bg-white shadow-md text-indigo-600' : 'text-slate-500 hover:bg-slate-200'}`}>{t('active')}</button>
                            <button onClick={() => {setShowHistory(true);}} className={`text-xs font-bold px-3 py-2 rounded-xl transition-all duration-200 ${showHistory ? 'bg-white shadow-md text-indigo-600' : 'text-slate-500 hover:bg-slate-200'}`}>{t('history')}</button>
                        </div>
                        <div className="flex gap-1 ml-auto mr-2">
                            <button onClick={expandAll} className="text-[11px] bg-white border border-slate-200 px-2.5 py-1.5 rounded-xl hover:bg-indigo-50 text-slate-600 transition-all duration-200" title={t('expand_all')}><ArrowDown size={16} aria-hidden="true"/></button>
                            <button onClick={collapseAll} className="text-[11px] bg-white border border-slate-200 px-2.5 py-1.5 rounded-xl hover:bg-indigo-50 text-slate-600 transition-all duration-200" title={t('collapse_all')}><ArrowUp size={16} aria-hidden="true"/></button>
                        </div>
                        <button onClick={() => setShowNotifications(false)} className="text-slate-500 p-1 text-lg font-bold">✕</button>
                    </div>
                    <div className="flex gap-2 pt-2 border-t border-slate-200">
                        <button onClick={handleRequestPermission} className={`flex-1 text-[11px] font-bold py-2 rounded-xl border flex items-center justify-center gap-1 transition-all duration-200 ${permStatus==='granted' ? 'bg-green-50 text-green-700 border-green-200' : 'bg-indigo-50 text-indigo-600 border-indigo-200 hover:bg-indigo-100'}`}>{permStatus==='granted' ? '' + t('notifications_active') : '' + t('activate_notifications')}</button>
                        <button onClick={deleteAllHistory} className="flex-1 text-[11px] font-bold py-2 rounded-xl border bg-red-50 text-red-600 border-red-200 hover:bg-red-100 flex items-center justify-center gap-1 transition-all duration-200">{t('delete_all_history')}</button>
                        <button disabled={pushTestLoading || !userModel?.id} onClick={async () => {
                          setPushTestLoading(true);
                          try {
                            const origin = typeof window !== 'undefined' ? window.location.origin : '';
                            const res = await fetch(origin + '/api/push-send', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + pb.authStore.token }, body: JSON.stringify({ notifications: [{ userId: userModel?.id, text: 'Test notificare push – dacă vezi asta pe ecran, push-urile funcționează.', link: '/' }] }) });
                            const data = await res.json();
                            if (data.error && res.status !== 200) alert(data.detail || data.error);
                            else if (data.sent > 0) alert(`Trimis pe ${data.sent} dispozitiv(e). Verifică telefonul (și ecranul de blocare).`);
                            else alert(`0 push-uri trimise. Abonamente găsite: ${data.subscriptionsFound ?? '?'}. Deschide app-ul pe telefon, acordă permisiunea la notificări, reîncarcă pagina, apoi încearcă din nou.`);
                          } catch (e) { alert('Eroare: ' + (e instanceof Error ? e.message : String(e))); }
                          setPushTestLoading(false);
                        }} className="flex-1 text-[11px] font-bold py-2 rounded-xl border bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200 flex items-center justify-center gap-1 transition-all duration-200 disabled:opacity-50" title={t('push_test_tooltip')}>{t('push_test')}</button>
                        {!showHistory && notificari.length > 0 && (<button onClick={markAllRead} className="flex-1 text-[11px] font-bold py-2 rounded-xl border bg-white text-indigo-600 border-indigo-200 hover:bg-indigo-50 flex items-center justify-center gap-1 transition-all duration-200">✓✓ {t('mark_all_read')}</button>)}
                    </div>
                </div>
                <div className="flex-1 min-h-0 overflow-y-auto max-h-[60vh] p-2 space-y-2 bg-slate-50/50">
                    {notificari.length === 0 ? <div className="text-center py-10 text-slate-400 text-sm">{showHistory ? t('empty_history') : t('no_new_notifications')}</div> : sortedGroupKeys.map(k => {
                            const items = groupedNotifications[k];
                            const orderId = getOrderIdFromLink(k);
                            const groupTitle = orderId && ordersMeta[orderId] ? ordersMeta[orderId] : (k === 'general' ? t('system') : t('notification'));
                            const isExpanded = expandedGroups[k] !== false; 
                            return (
                                <div key={k} className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden mb-2 transition-all duration-200 hover:shadow-md">
                                    <div onClick={() => toggleGroup(k)} className="p-2.5 flex justify-between items-center cursor-pointer hover:bg-indigo-50/80 transition-colors duration-200 bg-slate-50/50">
                                        <span className="text-xs font-bold text-slate-700 truncate flex-1">{groupTitle}</span>
                                        <span className="text-slate-400 text-[11px] ml-2 font-mono bg-white px-1 rounded border">{items.length}</span>
                                    </div>
                                    {isExpanded && (
                                        <div className="divide-y divide-slate-100">
                                            {items.map((n) => (
                                                <div key={n.id} className="p-3 hover:bg-slate-50 flex gap-2 group relative">
                                                    <div className="flex-1 cursor-pointer" onClick={() => handleLinkClick(n.link, n.id)}>
                                                        <p className={`text-xs leading-relaxed ${n.citit ? 'text-slate-500' : 'text-slate-800 font-medium'}`}>{n.text}</p>
                                                        <span className="text-[11px] text-slate-400 mt-1 block">{new Date(n.created).toLocaleString('ro-RO', { month: 'short', day: 'numeric', hour: '2-digit', minute:'2-digit' })}</span>
                                                    </div>
                                                    {!n.citit && (<button onClick={(e) => markAsRead(n.id, e)} className="self-center p-2 text-slate-300 hover:text-indigo-600 hover:bg-indigo-50 rounded-full transition-all" title={t('mark_read')}>✓</button>)}
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            );
                        })
                    }
                </div>
            </div>
      )}
    </>
  );
}
