"use client";
import {AlertCircle,HelpCircle,Layers} from 'lucide-react';
import {isOrderDelivered,orderDeadlineLate,type DeliveryStatus} from '@/lib/orderDelivery';
import {lucrareTeren} from '@/lib/montaje';
export default function OrderDeadline({order,statuses,t}:{order:{id:string;status?:string;tip_deadline?:string;data_start?:string;termen_limita?:string;transe_livrare?:unknown[]};statuses:DeliveryStatus[];t:(key:string)=>string}){
  const delivered=isOrderDelivered(order.status,statuses),type=order.tip_deadline||'fix',late=orderDeadlineLate(order,statuses),color=delivered?'!text-black':late?'font-semibold text-red-700':'text-slate-800';
  if(lucrareTeren(order.id)&&type==='flexibil'&&order.data_start&&order.termen_limita)return <span data-ui-type="ordersDeadline" data-order-delivered={delivered||undefined} className="text-[13px] font-medium text-slate-800">{new Date(order.data_start).toLocaleDateString('ro-RO')} – {new Date(order.termen_limita).toLocaleDateString('ro-RO')}</span>;
  if(type==='tbd')return <span data-ui-type="ordersDeadline" data-order-delivered={delivered||undefined} className={`flex items-center gap-1 text-[13px] font-medium ${delivered?'!text-black':'text-slate-500'}`}>{t('tbd')}</span>;
  const date=order.termen_limita?new Date(order.termen_limita):null,valid=date&&Number.isFinite(date.getTime()),count=Array.isArray(order.transe_livrare)?order.transe_livrare.length:0;
  return <div className="flex flex-col leading-none"><span data-ui-type="ordersDeadline" data-order-delivered={delivered||undefined} className={`flex items-center gap-1 text-[13px] font-medium ${color}`}>{late&&<AlertCircle size={13}/>} {valid?date.toLocaleDateString('ro-RO'):type==='in_transe'?t('transe'):t('na')}{type==='estimat'&&<HelpCircle size={13}/>}</span>{type==='in_transe'&&<span data-ui-type="ordersDeadline" data-order-delivered={delivered||undefined} className={`flex items-center gap-0.5 text-[13px] font-medium ${delivered?'!text-black':'text-slate-600'}`}><Layers size={11}/>{count} {t('transe_short')}</span>}</div>;
}
