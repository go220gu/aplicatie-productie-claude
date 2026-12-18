"use client";
import {useEffect,useId,useRef,useState} from 'react';

export type SearchSuggestion={id:string;label:string;color?:string};
/** Focus stays in the input while arrows select an option in its own scroll area. */
export default function SearchSuggestionInput({value,onChange,options,onSelect,onUnmatchedEnter,placeholder,className='',autoFocus=false,label}:{value:string;onChange:(value:string)=>void;options:SearchSuggestion[];onSelect:(id:string)=>void;onUnmatchedEnter?:()=>void;placeholder?:string;className?:string;autoFocus?:boolean;label:string}){
  const [open,setOpen]=useState(false),[selected,setSelected]=useState('');
  const listId=useId(),list=useRef<HTMLDivElement>(null);
  const index=Math.max(0,options.findIndex(option=>option.id===selected));
  const expanded=open&&options.length>0,active=expanded?options[index]:undefined;
  const activeId=active?.id;
  useEffect(()=>{if(activeId)list.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({block:'nearest'});},[activeId,expanded]);
  const choose=(id:string)=>{onSelect(id);setOpen(false);setSelected('');};
  return <div className="relative">
    <input role="combobox" aria-label={label} aria-autocomplete="list" aria-expanded={expanded} aria-controls={expanded?listId:undefined} aria-activedescendant={active?`${listId}-${active.id}`:undefined} autoFocus={autoFocus} value={value} placeholder={placeholder} className={className}
      onChange={event=>{setSelected('');setOpen(true);onChange(event.target.value);}}
      onFocus={()=>setOpen(true)} onBlur={()=>setOpen(false)}
      onKeyDown={event=>{
        if(event.nativeEvent.isComposing)return;
        if(event.key==='ArrowDown'||event.key==='ArrowUp'){
          event.preventDefault();event.stopPropagation();
          if(!options.length)return;
          const next=!expanded?(event.key==='ArrowDown'?0:options.length-1):(index+(event.key==='ArrowDown'?1:-1)+options.length)%options.length;
          setOpen(true);setSelected(options[next].id);
        }else if(event.key==='Enter'){
          event.preventDefault();event.stopPropagation();if(active)choose(active.id);else onUnmatchedEnter?.();
        }else if(event.key==='Escape'&&open){event.preventDefault();event.stopPropagation();setOpen(false);}
      }}/>
    {expanded&&<div ref={list} id={listId} role="listbox" aria-label={`Rezultate ${label}`} className="absolute left-0 top-full z-[1000] mt-1 max-h-40 w-full overflow-y-auto rounded border border-slate-200 bg-white shadow-lg">
      {options.map((option,i)=><button type="button" role="option" id={`${listId}-${option.id}`} aria-selected={i===index} tabIndex={-1} key={option.id} className={`flex w-full items-center gap-2 border-b border-slate-50 p-2 text-left text-sm last:border-0 ${i===index?'bg-indigo-100 text-indigo-900':'hover:bg-indigo-50'}`} onMouseEnter={()=>setSelected(option.id)} onPointerDown={event=>event.preventDefault()} onClick={()=>choose(option.id)}>
        {option.color&&<span className="h-3 w-3 shrink-0 rounded-full" style={{backgroundColor:option.color}}/>}<span>{option.label}</span>
      </button>)}
    </div>}
  </div>;
}
