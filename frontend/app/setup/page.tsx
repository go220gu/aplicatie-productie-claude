"use client";
import React, { useState } from 'react';
import { descarcaExtensiaChrome, descarcaScriptulSafari } from '@/lib/extensieIbee';
import Sidebar from "@/components/Sidebar";
import { Download, Monitor, Puzzle, AlertTriangle, FileJson, FileCog, Command, Compass } from 'lucide-react';

export default function SetupPage() {
  const [osTab, setOsTab] = useState<'win' | 'mac'>('win');

  return (
    <div className="flex min-h-screen bg-slate-50">
      <Sidebar />
      <main className="w-full md:ml-64 p-8 pt-20 md:pt-8 transition-all duration-300">
        
        <div className="max-w-4xl mx-auto">
            <h1 className="text-3xl font-bold text-slate-800 mb-2">Pregătirea calculatorului</h1>
            <p className="text-slate-500 mb-8">Urmează acești pași pe fiecare calculator nou dacă folosești importul din iBee sau deschiderea folderelor din aplicație. Nu sunt necesari pentru restul aplicației.</p>

            <div className="grid gap-8">
                
                {/* --- SECTIUNEA 1: EXTENSIA iBEE --- */}
                <div className="bg-white rounded-xl shadow-sm border border-indigo-100 overflow-hidden">
                    <div className="bg-indigo-50/50 p-4 border-b border-indigo-100 flex items-center gap-3">
                        <div className="bg-white p-2 rounded-lg shadow-sm text-indigo-600">
                            <Puzzle size={24} />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-slate-800">1. Extensia Browser (Import iBee)</h2>
                            <p className="text-xs text-slate-500">Permite preluarea automată a comenzilor din platforma iBee.</p>
                        </div>
                    </div>
                    
                    <div className="p-6">
                        {/* TABURI OS PENTRU EXTENSIE (Desi e similar, instructiunile difera usor) */}
                        <div className="flex gap-4 mb-6 border-b border-slate-100 pb-2">
                            <button onClick={() => setOsTab('win')} className={`pb-2 text-sm font-bold flex items-center gap-2 transition ${osTab === 'win' ? 'text-indigo-600 border-b-2 border-indigo-600' : 'text-slate-400 hover:text-slate-600'}`}>
                                <Monitor size={16}/> Windows (Chrome)
                            </button>
                            <button onClick={() => setOsTab('mac')} className={`pb-2 text-sm font-bold flex items-center gap-2 transition ${osTab === 'mac' ? 'text-indigo-600 border-b-2 border-indigo-600' : 'text-slate-400 hover:text-slate-600'}`}>
                                <Command size={16}/> macOS (Safari)
                            </button>
                        </div>

                        {osTab === 'win' ? (
                            <div className="flex flex-col md:flex-row gap-6 animate-in fade-in slide-in-from-left-4 duration-300">
                                <div className="flex-1 space-y-4">
                                    <div className="flex items-start gap-3">
                                        <div className="bg-indigo-100 text-indigo-700 w-6 h-6 flex items-center justify-center rounded-full text-xs font-bold mt-0.5">1</div>
                                        <div>
                                            <p className="font-bold text-sm text-slate-700">Descarcă Arhiva</p>
                                            <p className="text-xs text-slate-500 mb-2">Salvează fișierul .zip pe Desktop.</p>
                                            <button type="button" onClick={() => void descarcaExtensiaChrome().catch(e => alert(e.message))} className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded text-sm font-bold transition-transform active:scale-95">
                                                <Download size={16} /> Descarcă Extensia (.zip)
                                            </button>
                                        </div>
                                    </div>

                                    <div className="flex items-start gap-3">
                                        <div className="bg-indigo-100 text-indigo-700 w-6 h-6 flex items-center justify-center rounded-full text-xs font-bold mt-0.5">2</div>
                                        <div>
                                            <p className="font-bold text-sm text-slate-700">Dezarhivează</p>
                                            <p className="text-xs text-slate-500">Dă click dreapta pe fișier &rarr; <b>Extract All</b>. Vei obține un folder simplu.</p>
                                        </div>
                                    </div>

                                    <div className="flex items-start gap-3">
                                        <div className="bg-indigo-100 text-indigo-700 w-6 h-6 flex items-center justify-center rounded-full text-xs font-bold mt-0.5">3</div>
                                        <div>
                                            <p className="font-bold text-sm text-slate-700">Instalează în Chrome</p>
                                            <ul className="text-xs text-slate-600 list-disc ml-4 space-y-1 mt-1">
                                                <li>Deschide Chrome și mergi la adresa: <code className="bg-slate-100 px-1 rounded">chrome://extensions</code></li>
                                                <li>Activează <b>Developer mode</b> (dreapta sus).</li>
                                                <li>Apasă butonul <b>Load unpacked</b> (stânga sus).</li>
                                                <li>Selectează folderul dezarhivat la pasul 2.</li>
                                            </ul>
                                        </div>
                                    </div>
                                </div>
                                <div className="md:w-1/3 bg-slate-50 rounded-lg border border-slate-200 p-4 flex flex-col items-center justify-center text-center">
                                    <div className="mb-3 p-3 bg-white rounded-full shadow-sm">
                                        <Puzzle size={32} className="text-indigo-600" aria-hidden="true"/>
                                    </div>
                                    <p className="text-xs font-bold text-slate-700 mb-1">Cum se folosește?</p>
                                    <p className="text-[10px] text-slate-500">
                                        Intră pe o comandă în iBee, apoi apasă iconița <span className="font-bold">(Puzzle)</span> din bara Chrome și selectează extensia noastră. Prețurile, TVA-ul și moneda vin din iBee și rămân cele de acolo.
                                        <br/><br/>Extensia descărcată de aici știe deja adresa <b>{typeof window === 'undefined' ? '' : window.location.origin}</b>. Dacă folosești altă adresă, clic dreapta pe extensie, <b>Options</b>. Ai versiunea veche? Șterge-o și instaleaz-o pe aceasta.
                                    </p>
                                </div>
                            </div>
                        ) : (
                            <div className="flex flex-col md:flex-row gap-6 animate-in fade-in slide-in-from-right-4 duration-300">
                                <div className="flex-1 space-y-4">
                                    <div className="bg-blue-50 p-3 rounded-lg border border-blue-100 text-xs text-blue-800 mb-4">
                                        Pe macOS (Safari), extensiile funcționează prin aplicația <b>Userscripts</b>.
                                    </div>

                                    <div className="flex items-start gap-3">
                                        <div className="bg-indigo-100 text-indigo-700 w-6 h-6 flex items-center justify-center rounded-full text-xs font-bold mt-0.5">1</div>
                                        <div>
                                            <p className="font-bold text-sm text-slate-700">Instalează Userscripts</p>
                                            <p className="text-xs text-slate-500 mb-2">Descarcă aplicația gratuită din Mac App Store.</p>
                                            <a href="https://apps.apple.com/us/app/userscripts/id1463298887" target="_blank" className="inline-flex items-center gap-2 bg-slate-800 hover:bg-black text-white px-4 py-2 rounded text-sm font-bold transition-transform active:scale-95">
                                                <Download size={16} /> Mac App Store
                                            </a>
                                        </div>
                                    </div>

                                    <div className="flex items-start gap-3">
                                        <div className="bg-indigo-100 text-indigo-700 w-6 h-6 flex items-center justify-center rounded-full text-xs font-bold mt-0.5">2</div>
                                        <div>
                                            <p className="font-bold text-sm text-slate-700">Activează în Safari</p>
                                            <p className="text-xs text-slate-500">Deschide Safari &rarr; Settings &rarr; Extensions &rarr; Bifează <b>Userscripts</b>.</p>
                                        </div>
                                    </div>

                                    <div className="flex items-start gap-3">
                                        <div className="bg-indigo-100 text-indigo-700 w-6 h-6 flex items-center justify-center rounded-full text-xs font-bold mt-0.5">3</div>
                                        <div>
                                            <p className="font-bold text-sm text-slate-700">Instalează Scriptul</p>
                                            <p className="text-xs text-slate-500 mb-2">Descarcă fișierul .js și adaugă-l în Userscripts.</p>
                                            <button type="button" onClick={() => void descarcaScriptulSafari().catch(e => alert(e.message))} className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded text-sm font-bold transition-transform active:scale-95">
                                                <FileJson size={16} /> Descarcă Script (.js)
                                            </button>
                                        </div>
                                    </div>
                                </div>
                                <div className="md:w-1/3 bg-slate-50 rounded-lg border border-slate-200 p-4 flex flex-col items-center justify-center text-center">
                                    <div className="mb-3 p-3 bg-white rounded-full shadow-sm">
                                        <Compass size={32} className="text-indigo-600" aria-hidden="true"/>
                                    </div>
                                    <p className="text-xs font-bold text-slate-700 mb-1">Cum se folosește?</p>
                                    <p className="text-[10px] text-slate-500">
                                        Când intri pe iBee, vei vedea un buton albastru plutitor <b>&quot;Trimite în Craftelis&quot;</b> în colțul dreapta-jos.
                                    </p>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* --- SECTIUNEA 2: NAS PROTOCOL --- */}
                <div className="bg-white rounded-xl shadow-sm border border-emerald-100 overflow-hidden">
                    <div className="bg-emerald-50/50 p-4 border-b border-emerald-100 flex items-center gap-3">
                        <div className="bg-white p-2 rounded-lg shadow-sm text-emerald-600">
                            <Monitor size={24} />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-slate-800">2. Conectare NAS (Foldere)</h2>
                            <p className="text-xs text-slate-500">Permite deschiderea și crearea folderelor pe server direct din browser.</p>
                        </div>
                    </div>

                    <div className="p-6">
                        <section id="explorer" className="mb-6 space-y-3 rounded-xl border border-blue-200 bg-blue-50 p-4">
                            <h3 className="font-bold text-blue-900">Deschidere în Explorer · Windows</h3>
                            <p className="text-sm text-blue-950">Configurează o singură dată fiecare cont Windows folosit. Butoanele „Explorer” vor deschide direct folderul; dacă adresa indică un fișier, îl vor selecta în folderul lui.</p>
                            <ol className="list-decimal space-y-2 pl-5 text-sm text-blue-950">
                                <li>Descarcă ambele fișiere de mai jos în același folder, păstrând denumirile.</li>
                                <li>Rulează <b>install_vertex_explorer.cmd</b>. Instalarea este pentru utilizatorul Windows curent și nu necesită drepturi de administrator.</li>
                                <li>Revino în aplicație și apasă „Explorer” lângă o adresă. Dacă browserul solicită confirmarea deschiderii aplicației, acceptă.</li>
                            </ol>
                            <div className="flex flex-wrap gap-2">
                                <a href="/downloads/vertex_explorer.ps1" download className="rounded border border-blue-300 bg-white px-3 py-2 text-sm font-bold text-blue-800">Descarcă vertex_explorer.ps1</a>
                                <a href="/downloads/install_vertex_explorer.cmd" download className="rounded border border-blue-300 bg-white px-3 py-2 text-sm font-bold text-blue-800">Descarcă instalatorul .cmd</a>
                            </div>
                            <p className="text-xs text-blue-900">Calculatorul trebuie să aibă acces la calea de rețea sau la discul indicat. Configurarea Browse și instalarea Explorer sunt independente.</p>
                        </section>
                        {/* TABURI OS PENTRU NAS */}
                        <div className="flex gap-4 mb-6 border-b border-slate-100 pb-2">
                            <button onClick={() => setOsTab('win')} className={`pb-2 text-sm font-bold flex items-center gap-2 transition ${osTab === 'win' ? 'text-emerald-600 border-b-2 border-emerald-600' : 'text-slate-400 hover:text-slate-600'}`}>
                                <Monitor size={16}/> Windows
                            </button>
                            <button onClick={() => setOsTab('mac')} className={`pb-2 text-sm font-bold flex items-center gap-2 transition ${osTab === 'mac' ? 'text-emerald-600 border-b-2 border-emerald-600' : 'text-slate-400 hover:text-slate-600'}`}>
                                <Command size={16}/> macOS
                            </button>
                        </div>

                        {osTab === 'win' ? (
                            <div className="flex flex-col md:flex-row gap-6 animate-in fade-in slide-in-from-left-4 duration-300">
                                <div className="flex-1 space-y-6">
                                    <div className="flex items-start gap-3">
                                        <div className="bg-emerald-100 text-emerald-700 w-6 h-6 flex items-center justify-center rounded-full text-xs font-bold mt-0.5">1</div>
                                        <div className="w-full">
                                            <div className="flex justify-between items-start">
                                                <div>
                                                    <p className="font-bold text-sm text-slate-700">Scriptul de Execuție</p>
                                                    <p className="text-xs text-slate-500">Acesta creează folderele fizic pe rețea.</p>
                                                </div>
                                                <a href="/downloads/vertex_opener.bat" download className="text-xs font-bold text-emerald-600 bg-emerald-50 px-3 py-1.5 rounded hover:bg-emerald-100 border border-emerald-200 flex items-center gap-1 transition">
                                                    <FileCog size={14}/> Download .bat
                                                </a>
                                            </div>
                                            <div className="mt-2 bg-slate-900 text-slate-300 p-3 rounded text-[10px] font-mono border border-slate-700">
                                                <p className="text-emerald-400 mb-1">Instrucțiuni critice:</p>
                                                1. Creează folderul <span className="text-white font-bold">C:\VertexApps</span> pe discul C.<br/>
                                                2. Mută fișierul <span className="text-white font-bold">vertex_opener.bat</span> descărcat în acel folder.
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex items-start gap-3">
                                        <div className="bg-emerald-100 text-emerald-700 w-6 h-6 flex items-center justify-center rounded-full text-xs font-bold mt-0.5">2</div>
                                        <div className="w-full">
                                            <div className="flex justify-between items-start">
                                                <div>
                                                    <p className="font-bold text-sm text-slate-700">Instalare Protocol</p>
                                                    <p className="text-xs text-slate-500">Învață Windows-ul să răspundă la comenzi din site.</p>
                                                </div>
                                                <a href="/downloads/install_vertex.reg" download className="text-xs font-bold text-blue-600 bg-blue-50 px-3 py-1.5 rounded hover:bg-blue-100 border border-blue-200 flex items-center gap-1 transition">
                                                    <FileJson size={14}/> Download .reg
                                                </a>
                                            </div>
                                            <p className="text-xs text-slate-500 mt-2">
                                                După descărcare, dă dublu-click pe fișierul <b>.reg</b> și acceptă modificările (Yes/Ok).
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <div className="flex flex-col md:flex-row gap-6 animate-in fade-in slide-in-from-right-4 duration-300">
                                <div className="flex-1 space-y-6">
                                    <div className="bg-orange-50 border border-orange-100 p-4 rounded-lg text-sm text-orange-800">
                                        <b>Suportul macOS pentru NAS</b> este momentan în lucru.<br/>
                                        Te rugăm să folosești versiunea Windows pentru a crea și șterge foldere.
                                    </div>
                                    <div className="opacity-50 pointer-events-none grayscale">
                                        <p className="text-center italic text-slate-400">Instrucțiunile vor apărea aici când modulul AppleScript este finalizat.</p>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* --- NOTA DE FINAL --- */}
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex gap-3 items-start">
                    <AlertTriangle className="text-amber-600 shrink-0" size={24} />
                    <div>
                        <h3 className="font-bold text-sm text-amber-800">Verificare Finală</h3>
                        <p className="text-xs text-amber-700 mt-1">
                            După ce ai parcurs pașii, repornește browserul.
                            <br/>La prima utilizare a butonului &quot;Deschide Folder&quot; sau &quot;Import iBee&quot;, browserul te va întreba dacă permiți acțiunea. Bifează <b>&quot;Always allow&quot;</b>.
                        </p>
                    </div>
                </div>

            </div>
        </div>
      </main>
    </div>
  );
}
