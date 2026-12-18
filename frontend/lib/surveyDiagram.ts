import type {SurveyDimension,SurveyPoint} from './surveys';
/** Shared dimension geometry for the interactive diagram and the vector PDF. */
export function surveyDimensionMark(dimension:SurveyDimension,index:number,points:SurveyPoint[]){
  const a=points.find(p=>p.id===dimension.a)!,b=points.find(p=>p.id===dimension.b)!,offset=35+(index%3)*26;
  const horizontal=dimension.axis==='horizontal',vertical=dimension.axis==='vertical';
  const x1=vertical?Math.min(a.x,b.x)-offset:a.x,y1=horizontal?Math.min(a.y,b.y)-offset:a.y,x2=vertical?x1:b.x,y2=horizontal?y1:b.y;
  return{a,b,x1,y1,x2,y2,labelX:(x1+x2)/2,labelY:(y1+y2)/2-9,label:`${dimension.id}${dimension.source==='calculated'?'*':''}${dimension.displayName?` · ${dimension.label}`:''}${dimension.value===null?'':`: ${dimension.value} mm`}`,color:dimension.value===null?'#f59e0b':dimension.source==='calculated'?'#0891b2':'#4f46e5'};
}
