"use client";
import { ordoneaza, seGaseste } from '@/lib/cautare';
import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown } from 'lucide-react';

type Option<T> = { id: string, label: string, extra?: T };

interface Props<T> {
    options: Option<T>[];
    value: string;
    onChange: (val: string, extra?: T) => void;
    placeholder?: string;
    className?: string;
    id?: string;
    onKeyDown?: (e: React.KeyboardEvent) => void; 
    onNavigate?: (direction: 'next' | 'prev') => void;
    autoFocus?: boolean;
    /** Evidențiază opțiunile cu preț în magazie (albastru). */
    highlightPricedOptions?: boolean;
    /** Procurement drafts must receive text immediately, including free-form names. */
    commitOnType?: boolean;
}

export default function SearchableSelect<T extends { hasPretInDb?: boolean; pret_unitar?: number | string; moneda?: string } | undefined = undefined>({ options, value, onChange, placeholder, className, id, onKeyDown, onNavigate, autoFocus, highlightPricedOptions = false, commitOnType = false }: Props<T>) {
    const [isOpen, setIsOpen] = useState(false);
    const [search, setSearch] = useState(value);
    const [highlightedIndex, setHighlightedIndex] = useState(0);
    const [dropdownStyle, setDropdownStyle] = useState<{ top: number; left: number; width: number }>({ top: 0, left: 0, width: 200 });
    
    const wrapperRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLDivElement>(null);

    useEffect(() => { setSearch(value); }, [value]);

    const filtered = ordoneaza(options.filter(o => seGaseste(o.label, search)), search, o => o.label);
    const selectedHasPret = highlightPricedOptions && options.some(
        (o) => o.label === value && o.extra?.hasPretInDb === true
    );

    useEffect(() => { setHighlightedIndex(0); }, [search]);

    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node) && !listRef.current?.contains(event.target as Node)) {
                setIsOpen(false);
                if (!commitOnType && search !== value) onChange(search);
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, [search, value, onChange, commitOnType]);

    // Position dropdown with fixed so it isn't clipped by overflow containers (e.g. table scroll)
    const updateDropdownPosition = () => {
        if (wrapperRef.current && typeof document !== 'undefined') {
            const rect = wrapperRef.current.getBoundingClientRect();
            setDropdownStyle({
                top: rect.bottom + 4,
                left: rect.left,
                width: Math.max(rect.width, 200),
            });
        }
    };
    useEffect(() => {
        if (isOpen) {
            updateDropdownPosition();
            window.addEventListener('scroll', updateDropdownPosition, true);
            window.addEventListener('resize', updateDropdownPosition);
            return () => {
                window.removeEventListener('scroll', updateDropdownPosition, true);
                window.removeEventListener('resize', updateDropdownPosition);
            };
        }
    }, [isOpen]);

    useEffect(() => {
        if (isOpen && listRef.current) {
            const activeItem = listRef.current.children[highlightedIndex] as HTMLElement;
            if (activeItem) activeItem.scrollIntoView({ block: 'nearest' });
        }
    }, [highlightedIndex, isOpen]);

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (onKeyDown) onKeyDown(e);

        if (isOpen) {
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                setHighlightedIndex(prev => (prev + 1) % filtered.length);
                return;
            } 
            if (e.key === 'ArrowUp') {
                e.preventDefault();
                setHighlightedIndex(prev => (prev - 1 + filtered.length) % filtered.length);
                return;
            } 
            if (e.key === 'Enter') {
                e.preventDefault(); 
                if (filtered.length > 0) {
                    const selected = filtered[highlightedIndex];
                    setSearch(selected.label);
                    onChange(selected.label, selected.extra);
                    setIsOpen(false);
                    if (onNavigate) onNavigate('next');
                }
                return;
            }
        }

        if (!isOpen && onNavigate) {
            const el = inputRef.current;
            if (el) {
                if (e.key === 'ArrowRight' && el.selectionStart === el.value.length) {
                    e.preventDefault();
                    onNavigate('next');
                }
                if (e.key === 'ArrowLeft' && el.selectionStart === 0) {
                    e.preventDefault();
                    onNavigate('prev');
                }
            }
        }

        if (e.key === 'ArrowDown' && !isOpen && filtered.length > 0) {
            setIsOpen(true);
        }
        else if (e.key === 'Tab') {
            setIsOpen(false);
        }
        else if (e.key === 'Escape' && isOpen) {
            e.preventDefault();
            setIsOpen(false);
        }
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setSearch(e.target.value);
        if (commitOnType) onChange(e.target.value);
        if (e.target.value.length > 0) setIsOpen(true);
        else setIsOpen(false);
    };

    return (
        <div className={`relative ${className}`} ref={wrapperRef}>
            <div className="relative flex items-center">
                <input
                    ref={inputRef}
                    id={id}
                    type="text"
                    autoFocus={autoFocus}
                    className={`w-full bg-transparent outline-none border-b border-transparent focus:border-indigo-400 transition-colors p-1 pr-6 text-sm font-medium ${selectedHasPret ? 'text-indigo-700 font-semibold' : ''}`}
                    placeholder={placeholder}
                    value={search}
                    onChange={handleChange}
                    onFocus={() => { if(search.length > 0) setIsOpen(true); }}
                    onKeyDown={handleKeyDown}
                    autoComplete="off"
                />
                <div className="absolute right-0 top-1.5 text-slate-300 pointer-events-none">
                    <ChevronDown size={10}/>
                </div>
            </div>
            
            {isOpen && filtered.length > 0 && typeof document !== 'undefined' && createPortal(
                <div
                    ref={listRef}
                    className="fixed z-[9999] bg-white border border-slate-200 shadow-xl rounded-md mt-1 max-h-60 overflow-y-auto text-sm"
                    style={{ top: dropdownStyle.top, left: dropdownStyle.left, width: dropdownStyle.width }}
                >
                    {filtered.map((opt, idx) => {
                        const priced = highlightPricedOptions && opt.extra?.hasPretInDb === true;
                        const itemClass = idx === highlightedIndex
                            ? 'bg-indigo-100 text-indigo-900 font-bold'
                            : priced
                              ? 'bg-indigo-50 text-indigo-800 hover:bg-indigo-100 border-l-2 border-indigo-400'
                              : 'text-slate-700 hover:bg-slate-50';
                        return (
                        <div
                            key={opt.id}
                            className={`p-2 cursor-pointer border-b border-slate-50 last:border-0 ${itemClass}`}
                            onMouseDown={(event) => {
                                event.preventDefault();
                                event.stopPropagation();
                                setSearch(opt.label);
                                onChange(opt.label, opt.extra);
                                setIsOpen(false);
                                if (onNavigate) onNavigate('next');
                            }}
                        >
                            <span>{opt.label}</span>
                            {priced && opt.extra?.pret_unitar != null && (
                                <span className="ml-2 text-[11px] font-bold text-indigo-600">
                                    {opt.extra.pret_unitar} {opt.extra.moneda || 'EUR'}
                                </span>
                            )}
                        </div>
                        );
                    })}
                </div>,
                document.body
            )}
        </div>
    );
}
