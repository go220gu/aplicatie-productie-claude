"use client";
import { ordoneaza, seGaseste } from '@/lib/cautare';
import {useEffect,useState} from 'react';
import pb from '@/lib/pocketbase';
import SearchSuggestionInput from './SearchSuggestionInput';

interface Props {
  category:string;
  value:string[];
  onChange:(value:string[])=>void;
  placeholder?:string;
  tagsPosition?:'above'|'below';
}
type Tag={id:string;nume:string;tip:string;culoare?:string};
export default function SmartTagInput({category,value,onChange,placeholder,tagsPosition='above'}:Props){
  const [inputValue,setInputValue]=useState(''),[tags,setTags]=useState<Tag[]>([]);
  useEffect(()=>{let alive=true;pb.collection('global_tags').getFullList<Tag>({sort:'nume',requestKey:null}).then(rows=>{if(alive)setTags(rows);}).catch(err=>console.error('Err tags:',err));return()=>{alive=false;};},[]);
  const suggestions=inputValue.trim()?ordoneaza(tags.filter(tag=>tag.tip.toLowerCase()===category.toLowerCase()&&seGaseste(tag.nume,inputValue)&&!value.includes(tag.nume)),inputValue,tag=>tag.nume):[];
  const add=(name:string)=>{if(!value.includes(name))onChange([...value,name]);setInputValue('');};
  return <div className="flex flex-col">
    <div className={`flex flex-wrap gap-2 ${tagsPosition==='below'?'order-last mt-2':'mb-2'}`}>
      {value.map(tag=><span key={tag} style={{backgroundColor:tags.find(t=>t.nume.toLowerCase()===tag.toLowerCase()&&t.tip.toLowerCase()===category.toLowerCase())?.culoare||'#64748b',color:'#fff'}} className="flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold shadow-sm transition hover:scale-105">
        {tag}<button type="button" aria-label={`Elimină ${tag}`} onClick={()=>onChange(value.filter(t=>t!==tag))} className="ml-1 font-bold hover:text-red-200">×</button>
      </span>)}
    </div>
    <SearchSuggestionInput label={category==='utilaj'?'Departamente':category==='persoana'?'Persoane':category} value={inputValue} onChange={setInputValue} placeholder={placeholder} className="w-full rounded border p-2 text-sm outline-none focus:border-blue-500"
      options={suggestions.map(tag=>({id:tag.id,label:tag.nume,color:tag.culoare}))} onSelect={id=>{const tag=suggestions.find(t=>t.id===id);if(tag)add(tag.nume);}} onUnmatchedEnter={()=>{if(inputValue.trim())add(inputValue.trim());}}/>
  </div>;
}
