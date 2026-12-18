"use client";
import { FeatureGate } from '@/context/AppFeaturesProvider';
import type { ComponentProps } from 'react';
import {useWarehouseReservations} from '@/context/StockReservationsProvider';
import {displayStockQuantity as number} from '@/lib/stockReservations';
function WarehouseReservationSummaryContent({materialId,physical,unit}:{materialId:string;physical:number;unit:string}){
  const context=useWarehouseReservations(materialId),stock=context?.error?undefined:context?.materials[materialId];
  return <div className="mt-0.5 text-[10px] text-slate-500" onClick={event=>event.stopPropagation()}>
    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5"><span>Fizic <b className="text-slate-700">{number(stock?.physical??physical)} {stock?.unit??unit}</b></span><span>Rezervat <b className="text-indigo-700">{stock?.reservationsOutdated?'De verificat':stock?number(stock.reserved):'—'}</b></span><span>Disponibil <b className={stock&&(stock.available<0||stock.incomplete)?'text-red-700':'text-emerald-700'}>{stock?.reservationsOutdated?'De verificat':stock?number(stock.available):'—'}</b></span>{context&&<button type="button" aria-label="Rezervări material" onClick={()=>context.open(materialId)} className="font-semibold text-indigo-700 underline decoration-indigo-200 underline-offset-2">Rezervări</button>}</p>
    {context?.error?<p className="text-amber-700">Rezervări neverificate. <button type="button" onClick={context.refresh} className="underline">Reîncearcă</button></p>:stock&&(stock.incomplete||stock.sources.some(source=>source.available<0))?<p className="text-red-700">Deficit sau conversie de verificat · Deschide rezervările</p>:null}
  </div>;
}

export default function WarehouseReservationSummary(props: ComponentProps<typeof WarehouseReservationSummaryContent>) {
  return <FeatureGate id="stockReservations"><WarehouseReservationSummaryContent {...props} /></FeatureGate>;
}
