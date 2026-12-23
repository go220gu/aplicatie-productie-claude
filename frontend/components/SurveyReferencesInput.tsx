"use client";
import PreviewImage from 'next/image';
import {useEffect,useRef,useState} from 'react';
import {X,ClipboardPaste,Paperclip} from 'lucide-react';
function FilePreview({file}:{file:File}) {
  const [src,setSrc]=useState('');
  useEffect(()=>{
    if(!file.type.startsWith('image/')) return;
    const reader=new FileReader();
    reader.onload=()=>{ if(typeof reader.result==='string') setSrc(reader.result); };
    reader.readAsDataURL(file);
    return ()=>{ reader.onload=null; reader.abort(); };
  },[file]);
  if(!file.type.startsWith('image/')) return <div className="flex h-20 items-center justify-center bg-slate-50 text-xs font-semibold text-slate-500">PDF</div>;
  return src ? <PreviewImage unoptimized width={1024} height={768} src={src} alt={file.name} className="h-20 w-full object-contain"/> : null;
}
export function clipboardImages(data:Pick<DataTransfer,'items'|'files'>):File[]{const files=Array.from(data.items||[]).filter(item=>item.kind==='file'&&item.type.startsWith('image/')).map(item=>item.getAsFile()).filter((file):file is File=>!!file);return files.length?files:Array.from(data.files||[]).filter(file=>file.type.startsWith('image/'));}
export default function SurveyReferencesInput({files,onChange,disabled=false,lockedCount=0}:{files:File[];onChange:(files:File[])=>void;disabled?:boolean;lockedCount?:number}){
  const picker=useRef<HTMLInputElement>(null);
  return <section data-tour="files" aria-label="Referințe vizuale" className="space-y-2">
    <h3 className="text-xs font-medium">Referințe vizuale · imagini sau PDF</h3>
    <div tabIndex={disabled?-1:0} aria-label="Lipește imagini din clipboard" aria-disabled={disabled} onPaste={event=>{if(disabled)return;const images=clipboardImages(event.clipboardData);if(images.length){event.preventDefault();onChange([...files,...images]);}}} className="rounded-lg border border-dashed border-indigo-300 bg-indigo-50/40 p-3 text-center outline-none focus-visible:ring-2 focus-visible:ring-indigo-400">
      <ClipboardPaste size={20} className="mx-auto mb-2 text-indigo-500"/><p className="text-xs text-slate-600">Click în această zonă, apoi <strong>Ctrl+V</strong> pentru capturi sau imagini copiate.</p>
      <button type="button" disabled={disabled} className="mt-3 inline-flex items-center gap-1.5 rounded border bg-white px-3 py-1.5 text-xs font-medium" onClick={()=>picker.current?.click()}><Paperclip size={13}/>Atașează fișiere</button>
      <input ref={picker} type="file" accept="image/*,.pdf" multiple disabled={disabled} className="hidden" onChange={event=>{onChange([...files,...Array.from(event.target.files||[])]);event.target.value='';}}/>
    </div>
    {files.length>0&&<div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{files.map((file,index)=><div key={`${index}:${file.name}`} className="relative rounded-lg border bg-white p-2"><FilePreview file={file}/><p className="mt-1 truncate text-[11px] text-slate-500" title={file.name}>{file.name}</p><button type="button" disabled={disabled||index<lockedCount} aria-label={`Elimină referința ${file.name}`} title={index<lockedCount?'Referință deja salvată':'Elimină atașamentul'} className="absolute right-1 top-1 rounded bg-white/95 p-1 text-red-600 shadow-sm disabled:opacity-30" onClick={()=>onChange(files.filter((_,i)=>i!==index))}><X size={13}/></button></div>)}</div>}
  </section>;
}
