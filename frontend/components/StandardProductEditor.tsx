/* eslint-disable @next/next/no-img-element -- PocketBase files and local upload previews use runtime URLs. */
"use client";

import { citesteSetariFirma } from '@/lib/setariFirma';
import { useEffect, useMemo, useState } from 'react';
import { Save, X, ImagePlus } from 'lucide-react';
import StandardProductConsumption from '@/components/StandardProductConsumption';
import { calculateProduct, money, newProduct, productErrors, type ProductData, type StandardProduct, type MaterialOption, type FormatOption, type ProcessOption } from '@/lib/standardProducts';

export default function StandardProductEditor({product,readOnly,materials,formats,processes,imageUrl,onClose,onSave}: {
  product:StandardProduct|null;readOnly:boolean;materials:MaterialOption[];formats:FormatOption[];processes:ProcessOption[];
  imageUrl:(product:StandardProduct,name:string)=>string;onClose:()=>void;onSave:(data:ProductData,keep:string[],files:File[])=>Promise<void>;
}) {
  const [data,setData]=useState<ProductData>(()=>product?structuredClone(product):newProduct());
  useEffect(()=>{if(product)return;let viu=true;void citesteSetariFirma().then(f=>{if(viu&&f.curs)setData(d=>d.exchangeRate===newProduct().exchangeRate?{...d,exchangeRate:f.curs}:d);}).catch(()=>{});return()=>{viu=false;};},[product]);
  const [keep,setKeep]=useState(product?.images||[]);
  const [files,setFiles]=useState<File[]>([]);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[dirty,setDirty]=useState(false);
  const previews=useMemo(()=>files.map(file=>URL.createObjectURL(file)),[files]);
  useEffect(()=>()=>previews.forEach(url=>URL.revokeObjectURL(url)),[previews]);
  useEffect(()=>{const handler=(e:BeforeUnloadEvent)=>{if(dirty){e.preventDefault();e.returnValue='';}};window.addEventListener('beforeunload',handler);return()=>window.removeEventListener('beforeunload',handler);},[dirty]);
  const patch=(value:Partial<ProductData>)=>{setData(current=>({...current,...value}));setDirty(true);};
  const close=()=>{if(!busy&&(!dirty||confirm('Renunți la modificările nesalvate ale produsului?')))onClose();};
  let totals:ReturnType<typeof calculateProduct>|null=null;
  try{totals=calculateProduct(data);}catch{}
  const input='mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm disabled:bg-slate-50';
  const number=(value:number)=>Number.isFinite(value)?value:'';
  return <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-2 backdrop-blur-sm sm:p-5" role="dialog" aria-modal="true" aria-label="Fișă produs standardizat">
    <form className="flex max-h-[94dvh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-slate-50 shadow-2xl" onSubmit={async e=>{
      e.preventDefault();const errors=productErrors(data);if(errors.length){setError(errors.join(' '));return;}
      setBusy(true);setError('');try{await onSave(data,keep,files);}catch(err){setError(err instanceof Error?err.message:'Produsul nu a putut fi salvat.');}finally{setBusy(false);}
    }}>
      <header className="flex items-center justify-between border-b bg-white px-5 py-4"><div><p className="text-[10px] font-bold uppercase tracking-widest text-indigo-600">Catalog · Fișă de produs</p><h2 className="mt-1 text-lg font-bold">{product?product.name:'Produs nou'}</h2></div><button type="button" aria-label="Închide fișa produsului" disabled={busy} onClick={close}><X size={21}/></button></header>
      <div className="overflow-y-auto p-4 sm:p-6">
        {error&&<p role="alert" className="mb-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
        <fieldset disabled={readOnly||busy} className="min-w-0 space-y-5">
          <div className="grid gap-4 md:grid-cols-[1.4fr_1fr]">
            <section className="rounded-xl border border-slate-200 bg-white p-4"><div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold sm:col-span-2">Denumire produs<input required maxLength={180} className={input} value={data.name} onChange={e=>patch({name:e.target.value})}/></label>
              <label className="text-xs font-semibold">Cod / SKU<input maxLength={80} className={input} value={data.code} onChange={e=>patch({code:e.target.value})}/></label>
              <label className="text-xs font-semibold">Categorie<input maxLength={100} className={input} value={data.category} onChange={e=>patch({category:e.target.value})}/></label>
              <label className="text-xs font-semibold sm:col-span-2">Descriere comercială / specificații<textarea rows={4} maxLength={6000} className={input} value={data.description} onChange={e=>patch({description:e.target.value})}/></label>
              <label className="text-xs font-semibold">Cantitate de referință<input required type="number" min="0.0001" step="any" className={input} value={number(data.baseQuantity)} onChange={e=>patch({baseQuantity:e.target.valueAsNumber})}/></label>
              <label className="text-xs font-semibold">UM produs<input required maxLength={24} className={input} value={data.unit} onChange={e=>patch({unit:e.target.value})}/></label>
              <label className="text-xs font-semibold">Curs · RON pentru 1 EUR<input required type="number" min="0.0001" step="any" className={input} value={number(data.exchangeRate)} onChange={e=>patch({exchangeRate:e.target.valueAsNumber})}/></label>
              <label className="text-xs font-semibold">Monedă de vânzare<select className={input} value={data.currency} onChange={e=>patch({currency:e.target.value as 'EUR'|'RON'})}><option>EUR</option><option>RON</option></select></label>
              <label className="text-xs font-semibold">Adaos peste cost · %<input required type="number" min="0" max="10000" step="any" className={input} value={number(data.markup)} onChange={e=>patch({markup:e.target.valueAsNumber})}/></label>
            </div></section>
            <section className="rounded-xl border border-slate-200 bg-white p-4"><h3 className="text-sm font-bold">Poze și randări</h3><p className="mt-1 text-xs text-slate-500">Maximum 8 imagini JPG, PNG sau WebP · 8 MB fiecare. Prima imagine este coperta; primele trei apar în ofertă.</p>
              <div className="mt-3 grid grid-cols-3 gap-2">{keep.map((name,i)=><div key={name} className="relative"><img alt={`Imagine produs ${i+1}`} src={product?imageUrl(product,name):''} className="aspect-square w-full rounded-lg border object-contain"/>{!readOnly&&<button type="button" aria-label="Elimină imagine existentă" className="absolute right-1 top-1 rounded-full bg-white p-1 text-rose-600" onClick={()=>{setKeep(keep.filter(file=>file!==name));setDirty(true);}}><X size={12}/></button>}</div>)}{previews.map((url,i)=><div key={url} className="relative"><img alt={`Imagine nouă ${i+1}`} src={url} className="aspect-square w-full rounded-lg border object-contain"/><button type="button" aria-label="Elimină imagine nouă" className="absolute right-1 top-1 rounded-full bg-white p-1 text-rose-600" onClick={()=>{setFiles(files.filter((_,index)=>index!==i));setDirty(true);}}><X size={12}/></button></div>)}</div>
              {!readOnly&&<label className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-indigo-300 px-3 py-2 text-xs font-semibold text-indigo-700"><ImagePlus size={15}/>Adaugă imagini<input type="file" multiple accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={e=>{
                const incoming=Array.from(e.target.files||[]);e.target.value='';
                if(keep.length+files.length+incoming.length>8||incoming.some(file=>file.size>8*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type))){setError('Alege maximum 8 imagini JPG, PNG sau WebP, de cel mult 8 MB fiecare.');return;}
                setFiles([...files,...incoming]);setDirty(true);setError('');
              }}/></label>}
              <div className="mt-5 rounded-xl bg-indigo-50 p-4"><p className="text-xs font-medium text-indigo-700">Preț orientativ / {data.unit||'UM'} · fără TVA</p><p className="mt-1 text-2xl font-bold text-indigo-950">{totals&&Number.isFinite(totals.unitPrice)?money(totals.unitPrice,data.currency):'—'}</p><p className="mt-2 text-xs text-indigo-700">Cost lot: {totals&&Number.isFinite(totals.cost)?money(totals.cost,data.currency):'—'} · preț = cost / cantitate × (1 + adaos / 100)</p></div>
            </section>
          </div>
          <StandardProductConsumption rows={data.consumption} onChange={consumption=>patch({consumption})} materials={materials} formats={formats} processes={processes} disabled={readOnly||busy}/>
        </fieldset>
      </div>
      <footer className="flex justify-end gap-2 border-t bg-white px-5 py-3"><button type="button" disabled={busy} onClick={close} className="rounded-lg border px-4 py-2 text-sm">{readOnly?'Închide':'Anulează'}</button>{!readOnly&&<button disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"><Save size={16}/>{busy?'Se salvează…':'Salvează produsul'}</button>}</footer>
    </form>
  </div>;
}
