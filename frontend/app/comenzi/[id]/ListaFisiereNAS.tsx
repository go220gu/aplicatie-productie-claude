"use client";
import React, { useState, useEffect } from 'react';
import OpenExplorerButton from '@/components/OpenExplorerButton';

const SUBFOLDERS = ["Vanzari", "Proiectare", "DTP", "Productie", "Livrare"];

export default function ListaFisiereNAS({ folderName, nasIp = "192.168.0.41" }: { folderName: string, nasIp?: string }) {
    const [files, setFiles] = useState<string[]>([]);
    const [loading, setLoading] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [mode, setMode] = useState<'web' | 'local'>('web'); 
    const [copied, setCopied] = useState(false);
    const [currentSubfolder, setCurrentSubfolder] = useState<string>("");

    // State pentru locatia alternativa
    const [useCustomPath, setUseCustomPath] = useState(false);
    const [customPathInput, setCustomPathInput] = useState("");

    const activePath = currentSubfolder ? `${folderName}/${currentSubfolder}` : folderName;
    const normalizedFolder = activePath.replace(/\//g, '\\');
    
    // Calea default (din imaginea ta)
    const defaultLocalPath = `\\\\${nasIp}\\Fileserv\\!!!Test Aplicatie\\${normalizedFolder}`;
    
    // Calea finala folosita pentru afisare si deschidere
    const finalLocalPath = useCustomPath ? customPathInput : defaultLocalPath;

    const loadFolder = React.useEffectEvent(() => fetchFiles());
    useEffect(() => {
        if (mode === 'web' && currentSubfolder) void loadFolder();
    }, [folderName, mode, currentSubfolder]);

    // Initializam campul custom cu calea default cand userul da click prima data
    useEffect(() => {
        if (!useCustomPath && !customPathInput) {
            setCustomPathInput(defaultLocalPath);
        }
    }, [defaultLocalPath, useCustomPath, customPathInput]);

    const fetchFiles = async () => {
        setLoading(true);
        try {
            const res = await fetch(`/api/nas?folder=${encodeURIComponent(activePath)}`);
            if (res.ok) { const data = await res.json(); setFiles(data.files || []); }
        } catch (e) { console.error(e); }
        finally { setLoading(false); }
    };

    const copyToClipboard = () => { navigator.clipboard.writeText(finalLocalPath); setCopied(true); setTimeout(() => setCopied(false), 2000); };

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (!e.target.files || e.target.files.length === 0) return;
        setUploading(true);
        const formData = new FormData();
        formData.append("file", e.target.files[0]);
        formData.append("folder", activePath);
        try {
            const res = await fetch('/api/nas/upload', { method: 'POST', body: formData });
            if (res.ok) { alert("✅ Fișier încărcat cu succes!"); fetchFiles(); } else { alert("❌ Eroare la upload."); }
        } catch (err) { console.error(err); alert("Eroare conexiune."); } 
        finally { setUploading(false); e.target.value = ''; }
    };

    return (
        <div className="bg-slate-800 rounded-lg p-4 text-white text-sm shadow-inner flex flex-col h-full min-h-[300px]">
            <div className="flex justify-between items-center mb-4">
                {currentSubfolder ? <button onClick={() => setCurrentSubfolder("")} className="text-xs bg-slate-600 hover:bg-slate-500 px-3 py-1 rounded flex items-center gap-1">⬅️ Înapoi</button> : <span className="text-xs font-bold text-slate-400">Structură Dosar</span>}
                <div className="bg-slate-700 p-1 rounded-lg inline-flex">
                    <button onClick={() => setMode('web')} className={`px-3 py-1.5 rounded text-xs font-bold transition-all ${mode === 'web' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}>🌍 Internet</button>
                    <button onClick={() => setMode('local')} className={`px-3 py-1.5 rounded text-xs font-bold transition-all ${mode === 'local' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}>🏢 Rețea</button>
                </div>
            </div>
            {mode === 'web' && (
                <div className="flex flex-col flex-1 min-h-0 animate-in fade-in">
                    {!currentSubfolder && <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-4">{SUBFOLDERS.map(sub => <button key={sub} onClick={() => setCurrentSubfolder(sub)} className="bg-slate-700 hover:bg-blue-600 p-4 rounded-xl flex flex-col items-center gap-2 transition-all border border-slate-600 hover:border-blue-400"><span className="text-3xl">📁</span><span className="font-bold text-sm">{sub}</span></button>)}</div>}
                    {currentSubfolder && (
                        <>
                            <div className="text-center text-slate-400 text-xs mb-2 font-mono border-b border-slate-700 pb-2">/{currentSubfolder}</div>
                            <div className="flex-1 overflow-y-auto custom-scrollbar mb-3 border border-slate-700 rounded p-2 bg-slate-900/50">
                                {loading ? <div className="text-slate-400 text-center py-4">⏳ Se caută fișiere...</div> : files.length === 0 ? <div className="text-slate-500 italic text-center py-4">Folder gol.</div> : <ul className="space-y-1">{files.map((f, i) => <li key={i} className="flex items-center gap-2 group p-1.5 hover:bg-slate-700 rounded border-b border-slate-700/50 last:border-0"><span className="text-lg">📄</span><a href={`/api/nas/download?folder=${encodeURIComponent(activePath)}&file=${encodeURIComponent(f)}`} target="_blank" className="hover:text-blue-300 truncate flex-1 font-mono text-xs">{f}</a><a href={`/api/nas/download?folder=${encodeURIComponent(activePath)}&file=${encodeURIComponent(f)}`} target="_blank" className="text-[10px] bg-slate-600 px-2 py-1 rounded hover:bg-blue-600 opacity-0 group-hover:opacity-100 transition-opacity">⬇️</a></li>)}</ul>}
                            </div>
                            <div className="pt-2 border-t border-slate-700"><label className={`block w-full text-center border-2 border-dashed border-slate-600 rounded-lg p-3 cursor-pointer hover:border-blue-500 hover:bg-slate-700 transition ${uploading ? 'opacity-50 pointer-events-none' : ''}`}><input type="file" className="hidden" onChange={handleFileUpload} /><span className="text-slate-400 text-xs font-bold">{uploading ? '⏳ Se încarcă...' : `📤 Upload în ${currentSubfolder}`}</span></label></div>
                        </>
                    )}
                </div>
            )}
            {mode === 'local' && (
                <div className="flex flex-col items-center justify-center py-6 text-center h-full animate-in zoom-in w-full">
                    <p className="text-slate-400 mb-2 text-xs uppercase tracking-wider font-bold">Adresa Rețea (LAN)</p>
                    
                    {/* ZONA PATH */}
                    <div className="w-full mb-4">
                        {useCustomPath ? (
                            <input 
                                type="text" 
                                value={customPathInput} 
                                onChange={(e) => setCustomPathInput(e.target.value)}
                                className="w-full bg-slate-900 p-3 rounded border border-blue-500 font-mono text-xs text-white shadow-inner outline-none focus:ring-2 focus:ring-blue-500"
                            />
                        ) : (
                            <div className="bg-slate-900 p-3 rounded border border-slate-600 font-mono text-xs select-all break-all w-full text-emerald-400 shadow-inner">
                                {defaultLocalPath}
                            </div>
                        )}
                        
                        {/* CHECKBOX LOCATIE ALTERNATIVA - CORECTAT AICI */}
                        <div className="flex items-center justify-end mt-2 gap-2">
                             <label className="text-xs text-slate-400 cursor-pointer select-none flex items-center gap-2">
                                <input 
                                    type="checkbox" 
                                    checked={useCustomPath} 
                                    onChange={(e) => {
                                        setCustomPathInput(e.target.checked ? defaultLocalPath : "");
                                        setUseCustomPath(e.target.checked);
                                    }}
                                    className="rounded bg-slate-700 border-slate-600 text-blue-500 focus:ring-0"
                                />
                                Locație alternativă
                             </label>
                        </div>
                    </div>

                    <div className="flex gap-3">
                        <button onClick={copyToClipboard} className={`px-4 py-2 rounded-lg font-bold shadow-md transition-all active:scale-95 flex items-center gap-2 ${copied ? 'bg-green-500' : 'bg-slate-600 hover:bg-slate-500'}`}>
                            {copied ? '✅ Copiat!' : '📋 Copiază Calea'}
                        </button>
                        
                        <OpenExplorerButton value={finalLocalPath} />
                    </div>
                    
                    <p className="text-[10px] text-slate-500 mt-4 max-w-xs border-t border-slate-700 pt-2">
                        * „Explorer” necesită instalarea din Setup → Deschidere în Explorer pe acest calculator.
                    </p>
                </div>
            )}
        </div>
    );
}
