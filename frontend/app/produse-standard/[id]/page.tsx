"use client";
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import FisaProdus, { type Pornire } from '@/components/estimare/FisaProdus';
import { Avertizare, Pagina, SeIncarca } from '@/components/ui/Baza';
import { useDate } from '@/hooks/useDate';
import { usePermissions } from '@/hooks/usePermissions';
import type { ArticolData, EstimateRecord } from '@/lib/estimateTypes';
import { normalizeFormulaConfig } from '@/lib/offerData';
import pb from '@/lib/pocketbase';
import { produsDinEstimare } from '@/lib/produseCatalog';
import { citesteSetariFirma } from '@/lib/setariFirma';
import { asStandardProduct, productImageUrl, TIPURI_POZA } from '@/lib/standardProductStore';
import { newProduct, PRODUCT_COLLECTION } from '@/lib/standardProducts';

const o = { requestKey: null }, INAPOI = { href: '/produse-standard', nume: 'Produse standardizate' };
const poza = async (url: string, nume: string) => { try { const r = await fetch(url), b = await r.blob(); return r.ok && TIPURI_POZA.includes(b.type) && b.size <= 8 * 1048576 ? [new File([b], nume, { type: b.type })] : []; } catch { return []; } };
export default function PaginaProdus() {
  const { id } = useParams<{ id: string }>(), parametri = useSearchParams(), router = useRouter(), { can, loading } = usePermissions(), drept = can('produse_standard'), dinProdus = parametri.get('din') || '', dinEstimare = parametri.get('estimare') || '';
  const { date, eroare, incarcat } = useDate<Pornire>(!loading && drept !== 'none' ? async () => {
    const firma = await citesteSetariFirma().catch(() => ({ curs: 0, moneda: 'RON' as const, tva: 21 }));
    if (id !== 'nou') { const p = asStandardProduct(await pb.collection(PRODUCT_COLLECTION).getOne(id, o)); return { produs: p, date: p, poze: [], curs: firma.curs }; }
    if (dinProdus) { const p = asStandardProduct(await pb.collection(PRODUCT_COLLECTION).getOne(dinProdus, o)); return { produs: null, date: { ...p, name: `${p.name} (copie)`.slice(0, 180), code: '' }, poze: (await Promise.all(p.images.map(n => poza(productImageUrl(p, n), n)))).flat(), curs: firma.curs }; }
    if (dinEstimare) {
      const e = await pb.collection('estimari').getOne<EstimateRecord>(dinEstimare, o), a = await pb.collection('estimari_articole').getOne<ArticolData>(e.articol_id, o), c = normalizeFormulaConfig(e.formula_config).catalog;
      return { produs: null, curs: firma.curs, poze: e.imagine_referinta ? await poza(pb.files.getURL(e, e.imagine_referinta), e.imagine_referinta) : [], date: produsDinEstimare({ nume: a.nume, tiraj: e.setari_financiare?.tiraj, curs: firma.curs || e.setari_financiare?.curs, descriere: e.descriere_tehnica, adaos: c?.adaos ?? e.setari_financiare?.marja, um: c?.um, moneda: firma.moneda, sectiuni: { materiale: e.json_materiale || [], procese: e.json_procese || [], ambalare: e.json_ambalare || [] } }) };
    }
    return { produs: null, date: { ...newProduct(), exchangeRate: firma.curs || newProduct().exchangeRate, currency: firma.moneda }, poze: [], curs: firma.curs };
  } : null, [], `${id}:${dinProdus}:${dinEstimare}`);
  if (!loading && drept === 'none') return <Pagina titlu="Produse standardizate"><Avertizare>Nu ai acces la catalog. Administratorul îl poate deschide pentru rolul tău din Administrare → Drepturi.</Avertizare></Pagina>;
  if (!incarcat || !date) return <Pagina titlu="Produs" inapoi={INAPOI}>{eroare ? <Avertizare ton="red">{eroare}</Avertizare> : <SeIncarca/>}</Pagina>;
  return <FisaProdus key={id} pornire={date} editabil={drept === 'edit'} dinEstimare={!!dinEstimare} salvat={id !== 'nou' && parametri.has('salvat')} inapoi={INAPOI} onCreat={nou => router.replace(`/produse-standard/${nou}?salvat=1`)}/>;
}
