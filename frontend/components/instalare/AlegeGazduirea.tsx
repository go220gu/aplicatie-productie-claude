"use client";
import { Building2, Cloud, Globe } from 'lucide-react';
import { Eticheta } from '@/components/ui/Baza';
import { CardAlegere, DeCopiat, Pasi } from './comun';

export type Gazduire = '' | 'local' | 'propriu';
export function AlegeGazduirea({ valoare, onAlege }: { valoare: Gazduire; onAlege: (g: Exclude<Gazduire, ''>) => void }) {
  return <div role="radiogroup" aria-label="Unde rulează aplicația" className="space-y-2.5">
    <CardAlegere ales={valoare === 'local'} onAlege={() => onAlege('local')} icon={<Building2 size={20}/>} titlu="Local, în firmă" text="Serverul este un calculator al firmei. Lucrul merge fără internet, iar fișierele pot sta pe server, pe NAS sau în cloud. Accesul din afară se poate adăuga oricând."/>
    <CardAlegere ales={valoare === 'propriu'} onAlege={() => onAlege('propriu')} icon={<Globe size={20}/>} titlu="Online, cu resursele firmei" text="Aplicația rulează pe un server închiriat de voi și se deschide de oriunde, pe domeniul vostru. Are nevoie permanent de internet."/>
    <CardAlegere ales={false} blocat onAlege={() => {}} icon={<Cloud size={20}/>} titlu="Online, găzduit de noi" eticheta={<Eticheta ton="amber">În pregătire</Eticheta>} text="Ne ocupăm noi de server, copii și actualizări. Costul lunar va fi afișat aici, înainte să accepți. Datele introduse acum se vor putea muta."/>
  </div>;
}
/** Un singur server Linux ține aplicația și baza de date împreună, ca actualizările și copiile să rămână cu un singur buton. */
export function PasiServerInchiriat() {
  return <div className="rounded-xl border border-slate-200 bg-slate-50 p-4"><Pasi>{[
    <p key="1">Închiriază un server virtual (VPS) cu <b>Ubuntu 22.04 sau 24.04</b>, minimum 2 procesoare, 4 GB memorie și 40 GB SSD, cu porturile 80 și 443 deschise. Aplicația și baza de date stau împreună pe el.</p>,
    <p key="2">Îndreaptă un domeniu sau subdomeniu al firmei către IP-ul lui.</p>,
    <div key="3" className="space-y-1.5"><p>Copiază pe el kitul Craftelis pentru Linux și rulează:</p><DeCopiat text="tar xzf Craftelis-*-linux-x64.tar.gz && sudo ./craftelis/instaleaza.sh"/></div>,
    <p key="4">Deschide adresa afișată la final și alege din nou <b>Online, cu resursele firmei</b>. Acolo legi domeniul și continui configurarea.</p>,
  ]}</Pasi><p className="mt-4 text-xs text-slate-500">Poți începe pe calculatorul de acum și te poți muta mai târziu cu o copie de siguranță; nu se pierde nimic.</p></div>;
}
