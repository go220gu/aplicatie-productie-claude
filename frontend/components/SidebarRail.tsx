"use client";
import type { CSSProperties, MouseEvent } from 'react';
import Link from 'next/link';
import { LayoutDashboard, ClipboardList, Clock, Package, CalendarDays, TriangleAlert, Boxes, Sparkles, ChartGantt, Warehouse, ShoppingCart, PackageCheck, Users, Factory, Truck, Settings, UserRound } from 'lucide-react';
import type { NAV_ITEMS } from '@/lib/uiCustomization';
import { useSidebarScroll } from '@/hooks/useSidebarScroll';

type Item = (typeof NAV_ITEMS)[number];
const icons = { dashboard: LayoutDashboard, personalTasks: ClipboardList, pontaj: Clock, orders: Package, calendar: CalendarDays, issues: TriangleAlert, standardProducts: Boxes, quickQuotes: Sparkles, gantt: ChartGantt, warehouse: Warehouse, supplies: ShoppingCart, orderedMaterials: PackageCheck, clients: Users, operator: Factory, hall: Factory, transport: Truck };

export default function SidebarRail({ items, pathname, label, admin, unread, hidden, onNavigate, scope, onAccount, accountOpen = false }: {
  items: Item[]; pathname: string; label: (item: Item) => string; admin: boolean; unread: number; hidden: boolean; onNavigate: () => void; scope: string; onAccount?: (event: MouseEvent<HTMLButtonElement>) => void; accountOpen?: boolean;
}) {
  const { scrollRef, contentRef } = useSidebarScroll(`sidebar-rail-scroll:${scope}`, !hidden);
  const active = items.filter(item => item.path === '/' ? pathname === '/' : pathname === item.path || pathname.startsWith(item.path + '/')).sort((a,b) => b.path.length - a.path.length)[0]?.id;
  return <div className="ui-rail" aria-hidden={hidden || undefined} inert={hidden}>
    <div ref={scrollRef} className="ui-rail-scroll" style={{ '--rail-count': Math.max(1,items.length) } as CSSProperties}><div ref={contentRef}><nav aria-label="Navigație principală" className="ui-rail-list">
      {items.map(item => {
        const Icon = icons[item.id], name = label(item);
        return <Link key={item.id} href={item.path} prefetch={false} aria-label={name} aria-current={active === item.id ? 'page' : undefined} onClick={onNavigate} className="ui-rail-tab" data-sidebar-item={item.id} style={{ '--rail-expanded-width': `${Math.min(276,56 + name.length * 7)}px` } as CSSProperties}>
          <span className="ui-rail-icon"><Icon size={17} aria-hidden="true"/>{item.id === 'operator' && unread > 0 && <span className="ui-rail-dot" aria-label={`${unread} departamente cu mesaje necitite`}/>}</span>
          <span className="ui-rail-label">{name}</span>
        </Link>;
      })}
    </nav></div></div>
    <div className="ui-rail-bottom">
      <Link href={admin ? '/admin' : '/admin/customization'} prefetch={false} aria-label={admin ? 'Administrare' : 'Personalizare'} aria-current={pathname.startsWith('/admin') ? 'page' : undefined} className="ui-rail-tab" onClick={onNavigate}>
        <span className="ui-rail-icon"><Settings size={17} aria-hidden="true"/></span><span className="ui-rail-label">{admin ? 'Administrare' : 'Personalizare'}</span>
      </Link>
      <button type="button" className="ui-rail-tab" aria-label="Cont, limbă și deconectare" aria-controls="app-account-menu" aria-expanded={accountOpen} aria-haspopup="dialog" data-sidebar-account onClick={onAccount}>
        <span className="ui-rail-icon"><UserRound size={17} aria-hidden="true"/></span><span className="ui-rail-label">Cont și preferințe</span>
      </button>
    </div>
  </div>;
}
