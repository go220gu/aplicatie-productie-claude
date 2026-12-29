"use client";
import { useEffect, useState } from 'react';
import StandardQuoteComposer from '@/components/StandardQuoteComposer';
import { useAuth } from '@/context/AuthProvider';
import pb from '@/lib/pocketbase';
import { downloadQuoteBlob, generateStandardQuote, persistStandardQuote, productImageUrl } from '@/lib/standardProductStore';
import type { StandardProduct } from '@/lib/standardProducts';

/** PDF de prezentare făcut direct din catalog, fără cerere. */
export default function OfertaPdfRapida({ produse, produs, onInchide, onSalvat }: { produse: StandardProduct[]; produs: StandardProduct | null; onInchide: () => void; onSalvat: () => void }) {
  const { user } = useAuth(), [date, setDate] = useState<{ clienti: string[]; sigla: string; curs: number; firma: string; tva: number } | null>(null);
  useEffect(() => { let viu = true; void Promise.all([pb.collection('clienti').getFullList({ sort: 'nume', fields: 'nume', requestKey: null }).catch(() => []), pb.collection('app_settings').getList(1, 1, { requestKey: null }).then(r => r.items[0]).catch(() => null)]).then(([c, s]) => { if (viu) setDate({ clienti: [...new Set(c.map(x => String(x.nume || '')).filter(Boolean))], sigla: s?.logo ? pb.files.getURL(s, s.logo) : '', curs: Number(s?.curs_eur) || 0, firma: String(s?.nume_firma || ''), tva: Number.isFinite(s?.cota_tva) ? Number(s!.cota_tva) : 21 }); }); return () => { viu = false; }; }, []);
  if (!date) return null;
  // Același curs ca în restul aplicației: cel al firmei, nu cel de la salvarea produsului.
  const cuCurs = (p: StandardProduct) => date.curs > 0 ? { ...p, exchangeRate: date.curs } : p;
  return <StandardQuoteComposer products={produse.map(cuCurs)} initialProduct={produs && cuCurs(produs)} clientNames={date.clienti} logo={date.sigla} initialIssuer={date.firma} initialVat={date.tva} imageUrls={p => p.images.map(n => productImageUrl(p, n))} userId={user?.id || ''} onClose={onInchide} onExport={async (oferta, id) => { const pdf = await generateStandardQuote(oferta); await persistStandardQuote(oferta, pdf, id); downloadQuoteBlob(pdf, oferta.reference); onSalvat(); }}/>;
}
