"use client";
import { Fragment, useLayoutEffect, useSyncExternalStore, type CSSProperties, type MouseEvent } from 'react';
import Link from 'next/link';
import { LayoutDashboard, ClipboardList, HardHat, MapPinned, Package, CalendarDays, Boxes, Sparkles, Warehouse, ShoppingCart, Users, Factory, Hammer, Truck, Settings, UserRound, Inbox, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import type { NAV_ITEMS } from '@/lib/uiCustomization';
import { useSidebarScroll } from '@/hooks/useSidebarScroll';

type Item = (typeof NAV_ITEMS)[number];
const icons = { dashboard: LayoutDashboard, requests: Inbox, deliveries: Truck, installations: HardHat, campaigns: MapPinned, personalTasks: ClipboardList, orders: Package, calendar: CalendarDays, standardProducts: Boxes, quickQuotes: Sparkles, warehouse: Warehouse, supplies: ShoppingCart, clients: Users, operator: Factory, hall: Hammer };

// Meniul pornește restrâns; alegerea se ține minte pe calculator și este aceeași pe toate paginile.
const CHEIE = 'vertex-meniu-extins', EVENIMENT = 'vertex-meniu';
const ascultaMeniu = (f: () => void) => { window.addEventListener(EVENIMENT, f); window.addEventListener('resize', f); return () => { window.removeEventListener(EVENIMENT, f); window.removeEventListener('resize', f); }; };
function meniuLat() { if (window.innerWidth < 900) return false; try { return localStorage.getItem(CHEIE) === '1'; } catch { return false; } }
function schimbaMeniul(lat: boolean) { try { localStorage.setItem(CHEIE, lat ? '1' : '0'); } catch { /* preferință opțională */ } window.dispatchEvent(new Event(EVENIMENT)); }

export default function SidebarRail({ firma, sigla, items, pathname, label, admin, unread, hidden, onNavigate, scope, onAccount, accountOpen = false, doarHala = false }: {
  doarHala?: boolean;
  firma?: string; sigla?: string | null; items: Item[]; pathname: string; label: (item: Item) => string; admin: boolean; unread: number; hidden: boolean; onNavigate: () => void; scope: string; onAccount?: (event: MouseEvent<HTMLButtonElement>) => void; accountOpen?: boolean;
}) {
  const { scrollRef, contentRef } = useSidebarScroll(`sidebar-rail-scroll:${scope}`, !hidden);
  const active = items.filter(item => item.path === '/' ? pathname === '/' : pathname === item.path || pathname.startsWith(item.path + '/')).sort((a,b) => b.path.length - a.path.length)[0]?.id;
  // Cu o ordine proprie, titlurile de grup s-ar repeta printre butoane; atunci rămâne o singură listă.
  const grupat = items.every((x, i) => !i || x.group === items[i - 1].group || !items.slice(0, i).some(y => y.group === x.group));
  const lat = useSyncExternalStore(ascultaMeniu, meniuLat, () => false);
  useLayoutEffect(() => { document.documentElement.toggleAttribute('data-rail-wide', lat); }, [lat]);
  return <div className="ui-rail" aria-hidden={hidden || undefined} inert={hidden}>
    <div ref={scrollRef} className="ui-rail-scroll" style={{ '--rail-count': Math.max(1,items.length) } as CSSProperties}><div ref={contentRef}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <div className="ui-rail-brand">{sigla ? <img src={sigla} alt=""/> : <span aria-hidden="true">{(firma || 'C').slice(0, 1)}</span>}<strong>{firma || 'Craftelis'}</strong></div><nav aria-label="Navigație principală" className="ui-rail-list">
      {items.map((item, index) => {
        const Icon = icons[item.id], name = label(item), grup = grupat && item.group && item.group !== items[index - 1]?.group ? item.group : '';
        return <Fragment key={item.id}>{grup && <span className="ui-rail-group">{grup}</span>}<Link href={item.path} prefetch={false} aria-label={name} aria-current={active === item.id ? 'page' : undefined} onClick={onNavigate} className="ui-rail-tab" data-sidebar-item={item.id} title={lat ? undefined : name}>
          <span className="ui-rail-icon"><Icon size={17} aria-hidden="true"/>{item.id === 'operator' && unread > 0 && <span className="ui-rail-dot" aria-label={`${unread} departamente cu mesaje necitite`}/>}</span>
          <span className="ui-rail-label">{name}</span>
        </Link></Fragment>;
      })}
    </nav></div></div>
    <div className="ui-rail-bottom">
      <button type="button" className="ui-rail-tab ui-rail-toggle" title={lat ? undefined : 'Extinde meniul'} aria-label={lat ? 'Restrânge meniul' : 'Extinde meniul'} aria-pressed={lat} onClick={() => schimbaMeniul(!lat)}><span className="ui-rail-icon">{lat ? <PanelLeftClose size={17} aria-hidden="true"/> : <PanelLeftOpen size={17} aria-hidden="true"/>}</span><span className="ui-rail-label">{lat ? 'Restrânge meniul' : 'Extinde meniul'}</span></button>
      {!doarHala && <Link href={admin ? '/admin' : '/admin/customization'} prefetch={false} title={lat ? undefined : admin ? 'Administrare' : 'Personalizare'} aria-label={admin ? 'Administrare' : 'Personalizare'} aria-current={pathname.startsWith('/admin') ? 'page' : undefined} className="ui-rail-tab" onClick={onNavigate}>
        <span className="ui-rail-icon"><Settings size={17} aria-hidden="true"/></span><span className="ui-rail-label">{admin ? 'Administrare' : 'Personalizare'}</span>
      </Link>}
      <button type="button" className="ui-rail-tab" title={lat ? undefined : 'Cont și preferințe'} aria-label="Cont, limbă și deconectare" aria-controls="app-account-menu" aria-expanded={accountOpen} aria-haspopup="dialog" data-sidebar-account onClick={onAccount}>
        <span className="ui-rail-icon"><UserRound size={17} aria-hidden="true"/></span><span className="ui-rail-label">Cont și preferințe</span>
      </button>
    </div>
  </div>;
}
