"use client";
import type { ReactNode } from 'react';
import { useSetariFirma } from '@/hooks/useSetariFirma';
import { ButonLink, Gol, Pagina, SeIncarca } from '@/components/ui/Baza';
import { SETARI, type IdSetare } from '@/lib/setariRoluri';

/** Deschide pagina de setări numai dacă administratorul a lăsat-o la îndemâna rolului; baza de date verifică la fel la salvare. */
export default function PazaSetare({ id, children }: { id: IdSetare; children: ReactNode }) {
  const { poate, incarcat } = useSetariFirma();
  if (incarcat && poate(id)) return <>{children}</>;
  const nume = SETARI.find(s => s.id === id)!.nume;
  return <Pagina titlu={nume}>{!incarcat ? <SeIncarca/> : <Gol titlu="Nu ai acces la această setare" text="Administratorul poate să o deschidă pentru rolul tău, din Administrare, Setări pe tip de utilizator." actiune={<ButonLink href="/">Înapoi la Acasă</ButonLink>}/>}</Pagina>;
}
