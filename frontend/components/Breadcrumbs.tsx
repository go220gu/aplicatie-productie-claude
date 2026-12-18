"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight } from "lucide-react";

export type BreadcrumbItem = {
  label: string;
  href?: string;
};

const PATH_LABELS: Record<string, string> = {
  comenzi: 'Comenzi',
  productie: 'Gantt',
  magazie: 'Magazie',
  clienti: 'Clienți',
  operator: 'Operator',
  estimari: 'Estimări',
  necesar: 'Necesar materiale',
  ofertare: 'Ofertare',
  proiectare: 'Proiectare',
  aprovizionare: 'Aprovizionare',
  setari: 'Setări',
  admin: 'Admin',
};

export default function Breadcrumbs({ items }: { items?: BreadcrumbItem[] }) {
  const pathname = usePathname();

  const segments = pathname.split('/').filter(Boolean);
  const crumbs: BreadcrumbItem[] = items && items.length > 0
    ? items
    : segments.map((seg, i) => {
        const href = '/' + segments.slice(0, i + 1).join('/');
        const label = PATH_LABELS[seg] || seg;
        return { label, href: i < segments.length - 1 ? href : undefined };
      });

  if (crumbs.length <= 1) return null;

  return (
    <nav className="ui-breadcrumbs flex items-center gap-1 text-sm text-slate-500 mb-4 flex-wrap">
      <Link href="/" className="hover:text-slate-800 font-medium transition-colors duration-200">Dashboard</Link>
      {crumbs.map((crumb, i) => (
        <span key={i} className="flex items-center gap-1">
          <ChevronRight size={14} className="text-slate-300 shrink-0" />
          {crumb.href ? (
            <Link href={crumb.href} className="hover:text-slate-800 font-medium transition-colors duration-200">{crumb.label}</Link>
          ) : (
            <span className="text-slate-800 font-bold truncate max-w-[200px]" title={crumb.label}>{crumb.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}
