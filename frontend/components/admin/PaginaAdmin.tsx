"use client";
import type { ComponentProps } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Lock } from 'lucide-react';
import { useAuth } from '@/context/AuthProvider';
import { usePermissions } from '@/hooks/usePermissions';
import { ADMIN_GROUPS, ADMIN_PAGES, accessibleAdminPages } from '@/lib/adminNavigation';
import { ButonLink, Gol, Pagina, SeIncarca } from '@/components/ui/Baza';

/** Paginile din aceeași zonă, una lângă alta. Apar numai cele la care contul are acces. */
function ZonaAdmin() {
  const cale = usePathname(), { user } = useAuth(), { can, loading } = usePermissions(), pagina = ADMIN_PAGES.find(p => p.path === cale), zona = ADMIN_GROUPS.find(g => g.id === pagina?.group);
  if (!zona || loading) return null;
  const pagini = accessibleAdminPages(!!user?.roluri?.includes('admin'), can).filter(p => p.group === zona.id);
  if (pagini.length < 2) return null;
  return <nav aria-label={zona.label} className="mb-6 flex gap-1 overflow-x-auto border-b border-slate-200">{pagini.map(p => <Link key={p.path} href={p.path} prefetch={false} aria-current={p.path === cale ? 'page' : undefined} className={`shrink-0 whitespace-nowrap border-b-2 px-3 pb-2.5 pt-1 text-sm ${p.path === cale ? 'border-indigo-600 font-semibold text-indigo-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>{p.tab}</Link>)}</nav>;
}
/** Cadrul comun al paginilor de administrare. `numaiAdmin` ține conținutul închis pentru celelalte roluri. */
export default function PaginaAdmin({ numaiAdmin = false, children, ...p }: Omit<ComponentProps<typeof Pagina>, 'sus' | 'inapoi'> & { numaiAdmin?: boolean }) {
  const { isAdmin, isLoading } = useAuth(), inchis = numaiAdmin && (isLoading || !isAdmin);
  return <Pagina {...p} actiuni={inchis ? undefined : p.actiuni} inapoi={isAdmin ? { href: '/admin', nume: 'Administrare' } : undefined}><ZonaAdmin/>{!inchis ? children : isLoading ? <SeIncarca/> : <Gol icon={Lock} titlu="Pagină rezervată administratorului" actiune={<ButonLink href="/">Înapoi la Acasă</ButonLink>}/>}</Pagina>;
}
