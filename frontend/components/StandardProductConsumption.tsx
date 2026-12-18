"use client";

import { Plus, Trash2 } from 'lucide-react';
import { CONSUMPTION_LABELS, materialFormatPrice, newConsumption, type ConsumptionKind, type ConsumptionRow, type MaterialOption, type FormatOption, type ProcessOption } from '@/lib/standardProducts';

export default function StandardProductConsumption({rows,onChange,materials,formats,processes,disabled=false}: {
  rows:ConsumptionRow[];onChange:(rows:ConsumptionRow[])=>void;materials:MaterialOption[];formats:FormatOption[];processes:ProcessOption[];disabled?:boolean;
}) {
  const change=(id:string,patch:Partial<ConsumptionRow>)=>onChange(rows.map(row=>row.id===id?{...row,...patch}:row));
  const input='w-full min-w-0 rounded-md border border-slate-200 bg-white px-2 py-2 text-xs disabled:bg-slate-50';
  return <div className="space-y-5">
    {(Object.keys(CONSUMPTION_LABELS) as ConsumptionKind[]).map(kind=><section key={kind} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex items-center justify-between bg-slate-50 px-4 py-3"><h3 className="text-sm font-bold">{CONSUMPTION_LABELS[kind]}</h3>{!disabled&&<button type="button" onClick={()=>onChange([...rows,newConsumption(kind)])} className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700"><Plus size={14}/>Adaugă rând</button>}</div>
      <datalist id={`standard-options-${kind}`}>{(kind==='procese'?processes:materials).map(item=><option key={item.id} value={item.nume}/>)}</datalist>
      <div className="overflow-x-auto"><table className="w-full min-w-[780px] text-left text-xs"><thead className="border-y border-slate-100 text-slate-500"><tr>{['Denumire','Format','UM','Consum','Preț / UM','Monedă','Fix / lot',''].map((label,i)=><th key={i} className="px-2 py-2 font-medium">{label}</th>)}</tr></thead><tbody>
        {rows.filter(row=>row.kind===kind).map(row=>{
          const material=materials.find(item=>item.nume===row.name);
          const availableFormats=material?.formate_suportate?.length?formats.filter(format=>material.formate_suportate?.includes(format.id)):formats.filter(format=>!format.material_id||format.material_id===material?.id);
          return <tr key={row.id} className="border-b border-slate-100 last:border-0">
            <td className="min-w-[200px] p-2"><input aria-label={`${CONSUMPTION_LABELS[kind]} — denumire`} disabled={disabled} className={input} list={`standard-options-${kind}`} value={row.name} placeholder="Din nomenclator sau text liber" onChange={e=>{
              const name=e.target.value;
              if(kind==='procese') {const process=processes.find(item=>item.nume===name);change(row.id,{name,...(process?{price:process.pret_implicit||0,unit:process.um||'op',currency:process.moneda||'RON'}:{})});}
              else {const selected=materials.find(item=>item.nume===name);change(row.id,{name,format:'',...(selected?{...materialFormatPrice(selected),unit:selected.unitate_masura||'buc'}:{})});}
            }}/></td>
            <td className="w-36 p-2"><input disabled={disabled||kind==='procese'} aria-label="Format consum" className={input} value={row.format} list={`standard-format-${row.id}`} onChange={e=>{const format=availableFormats.find(item=>item.nume===e.target.value);change(row.id,{format:e.target.value,...(material&&format?materialFormatPrice(material,format):{})});}}/><datalist id={`standard-format-${row.id}`}>{availableFormats.map(format=><option key={format.id} value={format.nume}/>)}</datalist></td>
            <td className="w-20 p-2"><input disabled={disabled} aria-label="Unitate consum" className={input} value={row.unit} onChange={e=>change(row.id,{unit:e.target.value})}/></td>
            <td className="w-24 p-2"><input disabled={disabled} aria-label="Cantitate consum" className={input} type="number" min="0" step="any" value={Number.isFinite(row.quantity)?row.quantity:''} onChange={e=>change(row.id,{quantity:e.target.valueAsNumber})}/></td>
            <td className="w-28 p-2"><input disabled={disabled} aria-label="Preț consum" className={input} type="number" min="0" step="any" value={Number.isFinite(row.price)?row.price:''} onChange={e=>change(row.id,{price:e.target.valueAsNumber})}/></td>
            <td className="w-20 p-2"><select disabled={disabled} aria-label="Monedă consum" className={input} value={row.currency} onChange={e=>change(row.id,{currency:e.target.value as 'EUR'|'RON'})}><option>EUR</option><option>RON</option></select></td>
            <td className="p-2 text-center"><input disabled={disabled} aria-label="Cost fix pe lot" type="checkbox" checked={row.fixed} onChange={e=>change(row.id,{fixed:e.target.checked})}/></td>
            <td className="p-2">{!disabled&&<button type="button" aria-label="Șterge consum" className="p-1 text-rose-600" onClick={()=>onChange(rows.filter(item=>item.id!==row.id))}><Trash2 size={15}/></button>}</td>
          </tr>;
        })}
      </tbody></table></div>
      {!rows.some(row=>row.kind===kind)&&<p className="px-4 py-4 text-xs text-slate-400">Nu sunt definite consumuri în această categorie.</p>}
    </section>)}
    <p className="text-xs leading-relaxed text-slate-500">Consumul este pentru cantitatea de referință a produsului. Rândurile „Fix / lot” se aplică o singură dată pe poziția din ofertă; celelalte se scalează cu tirajul. Alegerea unui material sau format preia prețul disponibil din magazie. Prețurile salvate rămân stabile până le modifici.</p>
  </div>;
}
