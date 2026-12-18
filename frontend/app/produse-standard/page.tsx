/* eslint-disable @next/next/no-img-element -- PocketBase files and local upload previews use runtime URLs. */
"use client";
import { processCurrency } from '@/lib/processPricing';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Plus, Search, Package, FileText, ArrowUpRight, Archive, RotateCcw, Pencil, RefreshCw, ImageIcon } from 'lucide-react';
import type { RecordModel } from 'pocketbase';
import Sidebar from '@/components/Sidebar';
import StandardProductEditor from '@/components/StandardProductEditor';
import StandardQuoteComposer from '@/components/StandardQuoteComposer';
import { useAuth } from '@/context/AuthProvider';
import { usePermissions } from '@/hooks/usePermissions';
import pb from '@/lib/pocketbase';
import { asStandardProduct, productImageUrl, saveStandardProduct, generateStandardQuote, persistStandardQuote, downloadQuoteBlob, downloadSavedQuote } from '@/lib/standardProductStore';
import { calculateProduct, money, PRODUCT_COLLECTION, QUOTE_COLLECTION, type ProductData, type StandardProduct, type StandardQuote, type MaterialOption, type FormatOption, type ProcessOption } from '@/lib/standardProducts';

const message=(error:unknown)=>error instanceof Error?error.message:'Operațiunea nu a putut fi finalizată.';
const normalized=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('ro-RO');
export default function StandardProductsPage() {
  const {user}=useAuth(),{can,loading:permissionsLoading}=usePermissions();
  const access=can('produse_standard'),editable=access==='edit';
  const [sidebarOpen,setSidebarOpen]=useState(true),[tab,setTab]=useState<'catalog'|'offers'>('catalog');
  useEffect(()=>{if(new URLSearchParams(window.location.search).get('tab')==='offers')setTab('offers');},[]);
  const [products,setProducts]=useState<StandardProduct[]>([]),[offers,setOffers]=useState<RecordModel[]>([]);
  const [materials,setMaterials]=useState<MaterialOption[]>([]),[formats,setFormats]=useState<FormatOption[]>([]),[processes,setProcesses]=useState<ProcessOption[]>([]);
  const [clients,setClients]=useState<string[]>([]),[logo,setLogo]=useState('');
  const [loading,setLoading]=useState(true),[error,setError]=useState(''),[warning,setWarning]=useState(''),[notice,setNotice]=useState('');
  const [search,setSearch]=useState(''),[archived,setArchived]=useState(false),[category,setCategory]=useState('');
  const [editor,setEditor]=useState<StandardProduct|null|undefined>(undefined),[quoteProduct,setQuoteProduct]=useState<StandardProduct|null|undefined>(undefined);
  const [revision,setRevision]=useState(0),[busyId,setBusyId]=useState('');
  useEffect(()=>{
    if(permissionsLoading||access==='none'||!user?.id)return;
    let current=true;
    const load=async()=>{
      setLoading(true);setError('');
      try{
        const [catalog,history]=await Promise.all([pb.collection(PRODUCT_COLLECTION).getFullList({sort:'name'}),pb.collection(QUOTE_COLLECTION).getFullList({sort:'-created',fields:'id,collectionId,collectionName,reference,client,created,document'})]);
        if(current){setProducts(catalog.map(asStandardProduct));setOffers(history);}
      }catch(err){if(current)setError(`${message(err)} Verifică dacă sunt instalate colecțiile produse_standard și oferte_standard și dacă rolul tău are acces.`);}
      finally{if(current)setLoading(false);}
    };
    void load();return()=>{current=false;};
  },[permissionsLoading,access,user?.id,revision]);
  useEffect(()=>{
    if(permissionsLoading||access==='none'||!user?.id)return;
    let current=true;
    void Promise.allSettled([
      pb.collection('materiale').getFullList<MaterialOption&RecordModel>({sort:'nume'}),
      pb.collection('formate').getFullList<FormatOption&RecordModel>({sort:'nume'}),
      pb.collection('procese_definitii').getFullList<ProcessOption&RecordModel>({sort:'nume'}),
      pb.collection('clienti').getFullList({sort:'nume'}),pb.collection('app_settings').getList(1,1),
    ]).then(results=>{
      if(!current)return;
      const [mat,form,proc,client,settings]=results;
      if(mat.status==='fulfilled')setMaterials(mat.value);
      if(form.status==='fulfilled')setFormats(form.value);
      if(proc.status==='fulfilled'&&settings.status==='fulfilled')setProcesses(proc.value.map(process=>({...process,moneda:processCurrency(settings.value.items[0]?.comenzi_defaults)})));
      if(client.status==='fulfilled')setClients([...new Set(client.value.map(row=>String(row.nume||row.name||'')).filter(Boolean))]);
      if(settings.status==='fulfilled'&&settings.value.items[0]?.logo)setLogo(pb.files.getURL(settings.value.items[0],settings.value.items[0].logo));
      if(results.some(result=>result.status==='rejected'))setWarning('Unele nomenclatoare nu au putut fi încărcate. Poți completa manual materialele, procesele și clientul.');
    });return()=>{current=false;};
  },[permissionsLoading,access,user?.id]);
  const categories=useMemo(()=>[...new Set(products.map(product=>product.category).filter(Boolean))].sort(),[products]);
  const filtered=products.filter(product=>product.archived===archived&&(!category||product.category===category)&&normalized(`${product.name} ${product.code} ${product.category} ${product.description}`).includes(normalized(search)));
  const filteredOffers=offers.filter(offer=>normalized(`${offer.reference} ${offer.client}`).includes(normalized(search)));
  const saveProduct=async(data:ProductData,keep:string[],files:File[])=>{
    if(!editable||editor===undefined)throw new Error('Nu ai drept de modificare.');
    const saved=await saveStandardProduct(data,editor,keep,files);
    setProducts(current=>[saved,...current.filter(product=>product.id!==saved.id)].sort((a,b)=>a.name.localeCompare(b.name,'ro')));
    setEditor(undefined);setNotice('Produsul și consumurile au fost salvate.');
  };
  const exportQuote=async(quote:StandardQuote,id:string)=>{
    if(!editable)throw new Error('Nu ai drept de modificare.');
    const blob=await generateStandardQuote(quote),record=await persistStandardQuote(quote,blob,id);
    setOffers(current=>[record,...current.filter(offer=>offer.id!==record.id)]);downloadQuoteBlob(blob,quote.reference);setNotice(`Oferta ${quote.reference} a fost salvată și exportată.`);
  };
  if(permissionsLoading)return <div className="p-8 text-slate-500">Se verifică accesul…</div>;
  if(access==='none')return <div className="p-8"><h1 className="text-xl font-bold">Produse standardizate</h1><p className="my-3 text-slate-500">Nu ai acces la această secțiune. Administratorul poate activa zona „Produse standardizate” pentru rolul tău.</p><Link href="/" className="text-indigo-700">Înapoi la dashboard</Link></div>;
  return <div className="min-h-dvh bg-slate-50"><Sidebar onToggle={setSidebarOpen}/><main className={`min-w-0 transition-[margin] ${sidebarOpen?'md:ml-64':''}`}>
    <header className="ui-page-header flex flex-wrap items-center justify-between gap-4 border-b bg-white py-5 pl-16 pr-5 sm:pl-20 sm:pr-8"><div><div className="mb-1 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.2em] text-indigo-600"><Package size={13}/>Catalog & ofertare</div><h1 className="text-2xl font-bold tracking-tight text-slate-950">Produse standardizate</h1><p className="mt-1 text-sm text-slate-500">Definești o dată. Ofertezi în câteva momente.</p></div><div className="flex gap-2">{editable&&<><button type="button" onClick={()=>setQuoteProduct(null)} className="inline-flex items-center gap-2 rounded-lg border border-indigo-200 bg-white px-4 py-2.5 text-sm font-semibold text-indigo-700"><FileText size={16}/>Ofertă nouă</button><button type="button" onClick={()=>setEditor(null)} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm"><Plus size={16}/>Produs nou</button></>}</div></header>
    <div className="mx-auto max-w-[1600px] p-4 sm:p-7">
      {error&&<div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}<button type="button" className="ml-2 underline" onClick={()=>setRevision(value=>value+1)}>Reîncearcă</button></div>}
      {warning&&<p role="status" className="mb-4 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">{warning}</p>}
      {notice&&<p role="status" className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      <div className="mb-6 flex flex-wrap items-center gap-3"><div className="inline-flex rounded-lg border bg-white p-1">{(['catalog','offers'] as const).map(value=><button type="button" key={value} onClick={()=>{setTab(value);setSearch('');}} className={`rounded-md px-4 py-2 text-sm font-semibold ${tab===value?'bg-indigo-50 text-indigo-800':'text-slate-500'}`}>{value==='catalog'?`Catalog · ${products.filter(product=>!product.archived).length}`:`Oferte salvate · ${offers.length}`}</button>)}</div><label className="relative min-w-[180px] flex-1"><Search size={16} className="absolute left-3 top-3 text-slate-400"/><input aria-label="Caută în produse sau oferte" className="w-full rounded-lg border bg-white py-2.5 pl-9 pr-3 text-sm" placeholder={tab==='catalog'?'Caută produs, cod, categorie…':'Caută ofertă sau client…'} value={search} onChange={e=>setSearch(e.target.value)}/></label>{tab==='catalog'&&<><select aria-label="Filtrează categoria" className="rounded-lg border bg-white px-3 py-2.5 text-sm" value={category} onChange={e=>setCategory(e.target.value)}><option value="">Toate categoriile</option>{categories.map(value=><option key={value}>{value}</option>)}</select><label className="flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={archived} onChange={e=>setArchived(e.target.checked)}/>Arhivate</label></>}<button type="button" aria-label="Reîncarcă produsele" disabled={loading} className="rounded-lg border bg-white p-2.5" onClick={()=>setRevision(value=>value+1)}><RefreshCw size={16}/></button></div>
      {loading?<p className="py-16 text-center text-slate-500">Se încarcă produsele și ofertele…</p>:tab==='catalog'?<>
        {!filtered.length&&<div className="rounded-2xl border border-dashed border-slate-300 bg-white p-14 text-center"><Package size={40} className="mx-auto text-indigo-300"/><h2 className="mt-4 text-lg font-bold">{products.length?'Niciun produs pentru filtrele alese.':'Primul produs începe aici.'}</h2><p className="mx-auto mt-2 max-w-md text-sm text-slate-500">Adaugă specificații, imagini și consumuri. Apoi alege cantitatea și pregătește o ofertă PDF pentru client.</p>{editable&&!error&&<button type="button" onClick={()=>setEditor(null)} className="mt-5 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white">Creează un produs</button>}</div>}
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">{filtered.map(product=>{
          let price='—';try{price=money(calculateProduct(product).unitPrice,product.currency);}catch{}
          return <article key={product.id} className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md">
            <button type="button" aria-label={`Deschide ${product.name}`} className="relative flex aspect-[4/3] items-center justify-center overflow-hidden bg-slate-100" onClick={()=>setEditor(product)}>{product.images[0]?<img alt={product.name} src={productImageUrl(product,product.images[0])} className="h-full w-full object-contain p-3 transition duration-300 group-hover:scale-[1.03]"/>:<ImageIcon size={48} className="text-slate-300"/>}<span className="absolute left-3 top-3 rounded-md bg-white/95 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-indigo-700">{product.category||'Standard'}</span>{product.archived&&<span className="absolute bottom-3 right-3 rounded bg-slate-800 px-2 py-1 text-xs text-white">Arhivat</span>}</button>
            <div className="flex flex-1 flex-col p-4"><p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{product.code||'Fără cod'}</p><h2 className="mt-1 text-base font-bold text-slate-950">{product.name}</h2><p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-500">{product.description||'Adaugă o descriere pentru prezentarea comercială.'}</p><div className="mt-auto pt-4"><p className="text-[10px] text-slate-400">Preț orientativ · {product.baseQuantity} {product.unit} · fără TVA</p><p className="text-xl font-bold text-indigo-950">{price}<span className="ml-1 text-xs font-normal text-slate-400">/ {product.unit}</span></p><div className="mt-4 flex items-center gap-2">{editable&&!product.archived&&<button type="button" onClick={()=>setQuoteProduct(product)} className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white">Ofertează<ArrowUpRight size={14}/></button>}<button type="button" aria-label={`Editează ${product.name}`} className="rounded-lg border p-2 text-slate-500" onClick={()=>setEditor(product)}><Pencil size={15}/></button>{editable&&<button type="button" aria-label={product.archived?'Reactivează produsul':'Arhivează produsul'} disabled={!!busyId} className="rounded-lg border p-2 text-slate-500 disabled:opacity-40" onClick={async()=>{setBusyId(product.id);setError('');try{await pb.collection(PRODUCT_COLLECTION).update(product.id,{archived:!product.archived});setProducts(current=>current.map(item=>item.id===product.id?{...item,archived:!item.archived}:item));}catch(err){setError(message(err));}finally{setBusyId('');}}}>{product.archived?<RotateCcw size={15}/>:<Archive size={15}/>}</button>}</div></div></div>
          </article>;
        })}</div>
      </>:<section className="overflow-hidden rounded-2xl border bg-white"><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="p-4">Ofertă</th><th className="p-4">Client</th><th className="p-4">Data salvării</th><th className="p-4 text-right">Document</th></tr></thead><tbody>{filteredOffers.map(offer=><tr key={offer.id} className="border-t"><td className="p-4 font-semibold">{offer.reference}</td><td className="p-4">{offer.client}</td><td className="p-4 text-xs text-slate-500">{new Date(offer.created).toLocaleDateString('ro-RO')}</td><td className="p-4 text-right"><button type="button" disabled={busyId===offer.id} className="inline-flex items-center gap-1 text-xs font-bold text-indigo-700 disabled:opacity-40" onClick={async()=>{setBusyId(offer.id);try{await downloadSavedQuote(offer);}catch(err){setError(message(err));}finally{setBusyId('');}}}><FileText size={14}/>Descarcă PDF</button></td></tr>)}</tbody></table></div>{!filteredOffers.length&&<p className="p-12 text-center text-sm text-slate-500">Ofertele salvate vor apărea aici, împreună cu PDF-ul original.</p>}</section>}
    </div>
  </main>{editor!==undefined&&<StandardProductEditor key={editor?.id||'new'} product={editor} readOnly={!editable} materials={materials} formats={formats} processes={processes} imageUrl={productImageUrl} onClose={()=>setEditor(undefined)} onSave={saveProduct}/>}{quoteProduct!==undefined&&editable&&<StandardQuoteComposer key={quoteProduct?.id||'empty'} products={products} initialProduct={quoteProduct} clientNames={clients} logo={logo} imageUrls={product=>product.images.map(name=>productImageUrl(product,name))} userId={user?.id||''} onClose={()=>setQuoteProduct(undefined)} onExport={exportQuote}/>}</div>;
}
