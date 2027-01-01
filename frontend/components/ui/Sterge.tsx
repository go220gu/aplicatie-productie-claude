"use client";
import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { mesajEroare } from '@/lib/apel';
import { Buton } from './Baza';

/** Butonul roșu de ștergere, același în liste și în fișe: întreabă o dată, șterge, apoi spune ce nu a mers. */
export default function Sterge({ nume, intrebare, sterge, onGata, onEroare, mic, disabled }: { nume: string; intrebare: string; sterge: () => Promise<unknown>; onGata: () => void; onEroare: (mesaj: string) => void; mic?: boolean; disabled?: boolean }) {
  const [ocupat, setOcupat] = useState(false);
  return <Buton mic={mic} fel="pericol" icon={Trash2} aria-label={nume} title={nume} disabled={disabled} ocupat={ocupat} onClick={async () => { if (!confirm(intrebare)) return; setOcupat(true); try { await sterge(); onGata(); } catch (e) { onEroare(mesajEroare(e)); } finally { setOcupat(false); } }}/>;
}
export const intrebareCerere = (titlu: string) => `Ștergi cererea „${titlu}”? Se șterg și fișierele, întrebările, estimarea și ofertele ei. Nu se mai poate reveni.`;
export const intrebareCampanie = (titlu: string) => `Ștergi campania „${titlu}”? Se șterg și locațiile, traseele, pozele de pe teren și linkurile ei. Nu se mai poate reveni.`;
export const intrebareMontaj = (titlu: string) => `Ștergi montajul „${titlu}”, cu pozele, semnătura și programările lui? Comanda legată rămâne.`;
