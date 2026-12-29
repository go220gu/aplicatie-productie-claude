"use client";
import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { Download, FolderOpen, Puzzle, type LucideIcon } from 'lucide-react';
import { descarcaExtensiaChrome } from '@/lib/extensieIbee';
import { mesajEroare } from '@/lib/apel';
import { Avertizare, Buton, Card, Optiuni, Pagina } from '@/components/ui/Baza';

const faraAbonare = () => () => {}, eMac = () => /Mac/i.test(navigator.platform), adresa = () => window.location.origin;
function Resursa({ icon: Icon, nume, pentru, text, buton, children }: { icon: LucideIcon; nume: string; pentru: string; text: ReactNode; buton: ReactNode; children: ReactNode }) {
  return <Card fara className="overflow-hidden"><div className="flex flex-wrap items-start gap-4 p-5"><span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-700"><Icon size={22}/></span><div className="min-w-0 flex-1 basis-64"><h2 className="text-base font-semibold text-slate-900">{nume}</h2><p className="text-xs font-medium text-slate-500">{pentru}</p><p className="mt-1.5 text-sm text-slate-600">{text}</p></div>{buton}</div><div className="border-t border-slate-100 bg-slate-50/60 px-5 py-4 text-sm text-slate-700">{children}</div></Card>;
}
export default function Resurse() {
  const mac = useSyncExternalStore(faraAbonare, eMac, () => false), aici = useSyncExternalStore(faraAbonare, adresa, () => ''), [ales, setAles] = useState<'win' | 'mac' | ''>(''), [eroare, setEroare] = useState(''), [ocupat, setOcupat] = useState(false), pe = ales || (mac ? 'mac' : 'win');
  const extensia = async () => { setOcupat(true); setEroare(''); try { await descarcaExtensiaChrome(); } catch (e) { setEroare(mesajEroare(e)); } finally { setOcupat(false); } };
  return <Pagina titlu="Resurse downloadabile" subtitlu="Două completări pentru calculatorul tău. Aplicația funcționează și fără ele.">
    <Avertizare ton="red" onInchide={() => setEroare('')}>{eroare}</Avertizare>
    <div className="space-y-5">
      <Resursa icon={Puzzle} nume="Extensia Chrome pentru iBee" pentru="Windows și macOS" text="Preia o comandă deschisă în iBee, cu articolele, prețurile și TVA-ul ei." buton={<Buton fel="principal" icon={Download} ocupat={ocupat} onClick={() => void extensia()}>Descarcă extensia</Buton>}>
        <Optiuni eticheta="Calculatorul tău" valoare={pe} onSchimba={setAles} optiuni={[['win', 'Windows'], ['mac', 'macOS']]}/>
        <ol className="mt-3 list-decimal space-y-1.5 pl-5">
          <li>{pe === 'win' ? <>Clic dreapta pe <b>craftelis-ibee.zip</b>, apoi <b>Extract All</b> (Extrage tot).</> : <>Dublu clic pe <b>craftelis-ibee.zip</b>; Finder face un dosar cu același nume.</>} Păstrează dosarul: Chrome citește extensia din el.</li>
          <li>În Chrome, deschide <code className="select-all rounded bg-white px-1.5 py-0.5 text-xs">chrome://extensions</code> și pornește <b>Developer mode</b>, în dreapta sus.</li>
          <li>Apasă <b>Load unpacked</b> și alege dosarul <b>craftelis-ibee</b>.</li>
          <li>Deschide o comandă în iBee și apasă extensia din bara Chrome.</li>
        </ol>
        {aici && <p className="mt-3 text-xs text-slate-500">Extensia descărcată de aici trimite comenzile la {aici}. Ca să schimbi adresa, apasă click dreapta pe iconița extensiei din Chrome și alege „Opțiuni”. Dacă ai o versiune mai veche, șterge-o înainte.</p>}
      </Resursa>
      <Resursa icon={FolderOpen} nume="Deschidere în Explorer" pentru="Windows" text="Butoanele „Explorer” din aplicație deschid direct dosarul comenzii." buton={<a href="/downloads/Craftelis-Explorer.exe" download className="inline-flex min-h-10 items-center justify-center gap-2 rounded-[0.625rem] bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700"><Download size={16}/>Descarcă programul</a>}>
        <ol className="list-decimal space-y-1.5 pl-5">
          <li>Pornește <b>Craftelis-Explorer.exe</b>. Se instalează singur, pentru contul tău de Windows, fără drepturi de administrator.</li>
          <li>Apasă „Explorer” lângă o adresă din aplicație și acceptă întrebarea browserului.</li>
        </ol>
        <p className="mt-3 text-xs text-slate-500">Pe calculatorul pe care a fost instalat Craftelis cu Setup, programul este deja pus. Calculatorul trebuie să ajungă la dosarele firmei. Programul nu este încă semnat, așa că Windows poate cere „Mai multe informații”, apoi „Executare”.</p>
      </Resursa>
    </div>
  </Pagina>;
}
