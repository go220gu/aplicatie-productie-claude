"use client";
import { Folder } from 'lucide-react';
import React, { useState, useEffect } from 'react';
import OpenExplorerButton from '@/components/OpenExplorerButton';

import pb from '@/lib/pocketbase';
import { usePermissions } from '@/hooks/usePermissions';

const SUBFOLDERS = ["Vanzari", "Proiectare", "DTP", "Productie", "Livrare"];

type Props = {orderId: string; folderName: string; nasIp?: string};
export default function ListaFisiereNAS(props: Props) {
    const { can, loading } = usePermissions();
    const level = can('fise_comanda');
    if (loading || level === 'none') return null;
    return <OrderFiles key={JSON.stringify([props.orderId,props.folderName,pb.authStore.record?.id])} {...props} editable={level === 'edit'} />;
}

function OrderFiles({orderId, folderName, nasIp = "", editable}: Props & {editable:boolean}) {
    const [files, setFiles] = useState<{id:string;name:string;url:string}[]>([]);
    const [failure,setFailure] = useState(false);
    const [revision,refresh] = React.useReducer(n=>n+1,0);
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
    
    const defaultLocalPath = nasIp ? `\\\\${nasIp}\\${normalizedFolder}` : normalizedFolder;
    
    // Calea finala folosita pentru afisare si deschidere
    const finalLocalPath = useCustomPath ? customPathInput : defaultLocalPath;

    useEffect(() => {
        if (mode !== 'web' || !currentSubfolder) return;
        const controller = new AbortController();
        const {signal} = controller;
        const params = new URLSearchParams({orderId,path:currentSubfolder});
        async function read() {
            setLoading(true);
            setFailure(false);
            try {
                const response = await fetch('/api/nas?' + params, {signal,cache:'no-store',headers:{Authorization:'Bearer ' + pb.authStore.token}});
                if (!response.ok) throw Error();
                const data = await response.json();
                if (!signal.aborted) setFiles(data);
            } catch {
                if (!signal.aborted) setFailure(true);
            } finally {
                if (!signal.aborted) setLoading(false);
            }
        }
        void read();
        return () => controller.abort();
    }, [orderId,mode,currentSubfolder,revision]);

    // Initializam campul custom cu calea default cand userul da click prima data
    useEffect(() => {
        if (!useCustomPath && !customPathInput) {
            setCustomPathInput(defaultLocalPath);
        }
    }, [defaultLocalPath, useCustomPath, customPathInput]);

    const copyToClipboard = () => { navigator.clipboard.writeText(finalLocalPath); setCopied(true); setTimeout(() => setCopied(false), 2000); };

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (!e.target.files || e.target.files.length === 0) return;
        setUploading(true);
        const formData = new FormData();
        formData.append("file", e.target.files[0]);
        formData.append("orderId", orderId);
        formData.append("path", currentSubfolder);
        try {
            const res = await fetch('/api/nas', { method: 'POST', headers:{Authorization:'Bearer ' + pb.authStore.token}, body: formData });
            if (res.ok) { alert("Fișier încărcat cu succes!"); refresh(); } else { alert("Eroare la upload."); }
        } catch (err) { console.error(err); alert("Eroare conexiune."); } 
        finally { setUploading(false); e.target.value = ''; }
    };

    return (
        <div className="bg-slate-800 rounded-lg p-4 text-white text-sm shadow-inner flex flex-col h-full min-h-[300px]">
            <div className="flex justify-between items-center mb-4">
                {currentSubfolder ? <button onClick={() => setCurrentSubfolder("")} className="text-xs bg-slate-600 hover:bg-slate-500 px-3 py-1 rounded flex items-center gap-1">Înapoi</button> : <span className="text-xs font-bold text-slate-400">Structură Dosar</span>}
                <div className="bg-slate-700 p-1 rounded-lg inline-flex">
                    <button onClick={() => setMode('web')} className={`px-3 py-1.5 rounded text-xs font-bold transition-all ${mode === 'web' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}>Internet</button>
                    <button onClick={() => setMode('local')} className={`px-3 py-1.5 rounded text-xs font-bold transition-all ${mode === 'local' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}>Rețea</button>
                </div>
            </div>
            {mode === 'web' && (
                <div className="flex flex-col flex-1 min-h-0 animate-in fade-in">
                    {!currentSubfolder && <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-4">{SUBFOLDERS.map(sub => <button key={sub} onClick={() => {setFiles([]);setCurrentSubfolder(sub);}} className="bg-slate-700 hover:bg-blue-600 p-4 rounded-xl flex flex-col items-center gap-2 transition-all border border-slate-600 hover:border-blue-400"><span className="text-3xl"><Folder size={16} aria-hidden="true"/></span><span className="font-bold text-sm">{sub}</span></button>)}</div>}
                    {currentSubfolder && (
                        <>
                            <div className="text-center text-slate-400 text-xs mb-2 font-mono border-b border-slate-700 pb-2">/{currentSubfolder}</div>
                            <div className="flex-1 overflow-y-auto custom-scrollbar mb-3 border border-slate-700 rounded p-2 bg-slate-900/50">
                                {loading ? <div className="text-slate-400 text-center py-4">Se caută fișiere...</div> : failure ? <button onClick={refresh}>Lista nu a putut fi încărcată. Reîncearcă</button> : files.length === 0 ? <div className="text-slate-500 italic text-center py-4">Folder gol.</div> : <ul className="space-y-1">{files.map(f => <li key={f.id} className="p-1.5 truncate">{f.url?.startsWith('https://') ? <a href={f.url} target="_blank" rel="noopener noreferrer" className="hover:text-blue-300">{f.name}</a> : f.name}</li>)}</ul>}
                            </div>
                            {editable && <div className="pt-2 border-t border-slate-700"><label className={`block w-full text-center border-2 border-dashed border-slate-600 rounded-lg p-3 cursor-pointer hover:border-blue-500 hover:bg-slate-700 transition ${uploading ? 'opacity-50 pointer-events-none' : ''}`}><input type="file" className="hidden" onChange={handleFileUpload} /><span className="text-slate-400 text-xs font-bold">{uploading ? 'Se încarcă...' : `Upload în ${currentSubfolder}`}</span></label></div>}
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
                            {copied ? 'Copiat!' : 'Copiază Calea'}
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
