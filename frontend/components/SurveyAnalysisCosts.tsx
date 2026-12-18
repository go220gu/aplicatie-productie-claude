import { usdCost } from '@/lib/quickQuoteUsage';
import { surveyAnalysisCosts } from '@/lib/surveyAnalysisCosts';
import type { SurveyItem } from '@/lib/surveys';

export default function SurveyAnalysisCosts({data}:{data:SurveyItem['data']}) {
  const summary=surveyAnalysisCosts(data);
  if(!summary.latest&&!data.live)return null;
  const state={pending:'În curs / fără confirmare',completed:'Finalizată',failed:'Nereușită',recorded:'Analiză anterioară'};
  return <section aria-label="Costuri analize imagine" className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
    {data.live&&<div className="rounded border border-indigo-200 bg-indigo-50 p-2"><b>Conversație live: {data.live.estimatedUsd===null?'cost necunoscut':`≈ ${usdCost(data.live.estimatedUsd)}`}{data.live.partial?' · posibil incomplet':''}</b><p>{data.live.seconds} secunde · {data.live.model} · Tarife: {data.live.pricingDate}. Separat de analizele imaginilor de mai jos; consum raportat de browser, de verificat în OpenAI.</p></div>}
    {summary.latest&&<>
    <p className="font-semibold text-slate-800">Ultima analiză: {summary.latest.cost===null?'cost necunoscut':`≈ ${usdCost(summary.latest.cost)}${summary.latest.partial?' (parțial)':''}`}</p>
    <p>{summary.unknownCount?'Subtotal estimat cunoscut':'Total estimat pentru acest element'}: {summary.knownCount?`≈ ${usdCost(summary.knownTotal)}`:'cost necunoscut'}{summary.unknownCount>0&&` · ${summary.unknownCount} ${summary.unknownCount===1?'cerere fără cost complet':'cereri fără cost complet'}`}</p>
    <details><summary className="cursor-pointer font-semibold text-indigo-700">Cost pentru fiecare analiză ({summary.rows.length})</summary>
      <ol className="mt-2 space-y-2">{summary.rows.map((row,index)=><li key={row.id} className="rounded border bg-white p-2">
        <p className="flex flex-wrap justify-between gap-1"><b>Analiza #{index+1} · {state[row.state]}</b><span>{row.cost===null?'Cost necunoscut':`≈ ${usdCost(row.cost)}${row.partial?' (parțial)':''}`}</span></p>
        {row.at&&<p>{new Date(row.at).toLocaleString('ro-RO',{timeZone:'Europe/Bucharest'})}</p>}
        {row.usage&&<p className="mt-1 break-words">{row.usage.model} · Intrare: {row.usage.inputTokens} tokenuri · Ieșire: {row.usage.outputTokens} tokenuri · Tarife: {row.usage.pricingDate}</p>}
      </li>)}</ol>
    </details>
    </>}
    <p>Estimare din consumul raportat de API, pentru fotografie, descriere și răspuns. Costul necunoscut nu este considerat zero. Facturarea efectivă se verifică în OpenAI.</p>
  </section>;
}
