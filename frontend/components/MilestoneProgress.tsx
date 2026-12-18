"use client";
import { milestoneStops, snapMilestone, type ProgressMilestone } from '@/lib/progressMilestones';
import type { ComponentProps, CSSProperties } from 'react';
type Props = Omit<ComponentProps<'input'>, 'type' | 'value' | 'onChange' | 'size'> & {
  value: number; onChange: (value: number) => void; points?: ProgressMilestone[]; skipped?: string[]; onSkip?: (id: string) => void;
};
export default function MilestoneProgress({ value, onChange, points = [], skipped = [], onSkip, className = '', disabled, onKeyDown, style, ...props }: Props) {
  const stops = milestoneStops(points, skipped);
  return <div className={points.length ? 'pt-3' : ''} style={{ '--milestone-color': style?.accentColor || '#4f46e5' } as CSSProperties}>
    <div className="relative">
      <div data-milestone-track aria-hidden className="pointer-events-none absolute left-[7px] right-[7px] top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-slate-200">
        <div className="h-full rounded-full" style={{ width: `${value}%`, backgroundColor: 'var(--milestone-color)' }}/>
      </div>
      {points.map(point => <div key={point.id} data-milestone-point={point.percent} className="absolute -top-3 z-20 flex -translate-x-1/2 flex-col items-center" style={{ left: `calc(${point.percent}% + ${7 - point.percent * 0.14}px)` }}>
        {onSkip && <button type="button" disabled={disabled} onClick={() => onSkip(point.id)} aria-pressed={skipped.includes(point.id)} aria-label={`${skipped.includes(point.id) ? 'Reactivează' : 'Nu se aplică'}: ${point.label}`} title={`${point.percent}% · ${point.label} · ${skipped.includes(point.id) ? 'Nu se aplică; click pentru reactivare' : 'Click: nu se aplică acestei operații'}`}
          className={`h-3 w-4 rounded text-[10px] leading-3 disabled:opacity-30 ${skipped.includes(point.id) ? 'bg-slate-200 text-slate-400' : 'text-slate-400 hover:bg-red-50 hover:text-red-600'}`}>×</button>}
        <span title={`${point.percent}% · ${point.label}${skipped.includes(point.id) ? ' · Nu se aplică' : ''}`} className={`block h-1 w-1 rounded-full ${skipped.includes(point.id) ? 'bg-slate-300' : 'bg-indigo-500'}`}/>
      </div>)}
      <input {...props} data-milestone-slider type="range" min={0} max={100} step={1} value={value} disabled={disabled}
        style={{ ...style, margin: 0, padding: 0, border: 0 }}
        onKeyDown={event => {
          onKeyDown?.(event);
          if (event.defaultPrevented || disabled || !stops.length || !['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'Home', 'End', 'PageDown', 'PageUp'].includes(event.key)) return;
          event.preventDefault();
          const next = event.key === 'Home' ? 0 : event.key === 'End' ? 100 : ['ArrowLeft', 'ArrowDown', 'PageDown'].includes(event.key) ? [...stops].reverse().find(stop => stop < value) ?? stops[0] : stops.find(stop => stop > value) ?? stops[stops.length - 1];
          event.currentTarget.value = String(next); onChange(next);
        }}
        onChange={event => {
          const next = snapMilestone(Number(event.currentTarget.value), points, skipped);
          // Reset the native thumb even when this snap equals the previous React state.
          event.currentTarget.value = String(next); onChange(next);
        }}
        className={`relative z-10 block h-5 w-full appearance-none bg-transparent cursor-pointer disabled:cursor-default disabled:opacity-60 [&::-webkit-slider-runnable-track]:h-[6px] [&::-webkit-slider-runnable-track]:bg-transparent [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:h-[14px] [&::-webkit-slider-thumb]:w-[14px] [&::-webkit-slider-thumb]:mt-[-4px] [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-0 [&::-webkit-slider-thumb]:bg-[var(--milestone-color)] [&::-moz-range-track]:h-[6px] [&::-moz-range-track]:bg-transparent [&::-moz-range-progress]:bg-transparent [&::-moz-range-thumb]:h-[14px] [&::-moz-range-thumb]:w-[14px] [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-[var(--milestone-color)] ${className}`}/>
    </div>
  </div>;
}
