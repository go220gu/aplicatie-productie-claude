"use client";
import { calloutLabel, calloutLayout, type PhotoCallout } from '@/lib/surveyPhotoCallouts';
import {SurveySymbol} from './SurveySymbol';

export default function SurveyCalloutMarks({ callouts, width, height, selectedId, onSelect }: {
  callouts: PhotoCallout[]; width: number; height: number; selectedId?: string; onSelect?: (callout: PhotoCallout) => void;
}) {
  const size = Math.max(width, height) / 42;
  return <>{callouts.map((callout, index) => {
    const { points, arrow, label } = calloutLayout(callout, width, height, size), selected = selectedId === callout.id;
    return <g key={callout.id} data-callout={callout.id} onPointerDown={e => { if (onSelect) e.stopPropagation(); }} onClick={e => { if (onSelect) { e.stopPropagation(); onSelect(callout); } }} style={{ cursor: onSelect ? 'pointer' : undefined }}>
      <polyline points={points.map(p => `${p.x},${p.y}`).join(' ')} fill="none" stroke="white" strokeWidth={size / 4} strokeLinecap="butt" />
      <polyline points={points.map(p => `${p.x},${p.y}`).join(' ')} fill="none" stroke="#b45309" strokeWidth={size / 9} />
      <polygon points={arrow.map(p => `${p.x},${p.y}`).join(' ')} fill="#d97706" stroke="#78350f" strokeWidth={size / 20} />
      {onSelect && <circle cx={label.x} cy={label.y} r={size * 1.4} fill="transparent" />}
      <rect x={label.x - size * .85} y={label.y - size * .7} width={size * 1.7} height={size * 1.4} rx={size / 3} fill={selected ? '#fde68a' : '#fffbeb'} stroke={selected ? '#f59e0b' : '#b45309'} strokeWidth={size / 14} />
      <g transform={`translate(${label.x-size*.5} ${label.y-size*.5})`} color="#92400e"><SurveySymbol id={callout.symbol} size={size}/></g>{callouts.length>1&&<text x={label.x+size*.7} y={label.y+size*.55} textAnchor="middle" fontSize={size*.5} fontWeight="bold" fill="#92400e">{index+1}</text>}
      <title>{calloutLabel(index, callouts.length,callout.symbol)} · {callout.text}</title>
    </g>;
  })}</>;
}
