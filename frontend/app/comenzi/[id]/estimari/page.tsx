"use client";
import { useParams } from 'next/navigation';
import ModulEstimare from './ModulEstimare';

export default function PaginaEstimari() { const { id } = useParams<{ id: string }>(); return <ModulEstimare key={id} comandaId={id}/>; }
