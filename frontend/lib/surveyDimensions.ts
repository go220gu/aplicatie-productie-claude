import type { SurveyDrawing, SurveyDimension } from './surveys';
import {syncSurveyAnchors} from './surveyGeometry';

const TOLERANCE=0.5; // mm, consistent with the existing layout check
type Edge={to:string;delta:number;dimension:string};
type Axis='horizontal'|'vertical';
export type SurveyDimensionIssue={ids:string[];message:string};
const valid=(value:number|null):value is number=>value!==null&&Number.isFinite(value)&&value>0&&value<=10000000;
const rounded=(value:number)=>Math.round(value*1000)/1000;
const number=(value:number)=>String(rounded(value));

/** Derive only from entered dimensions and shared axis levels, never photograph distances. */
export function reconcileSurveyDimensions(input:SurveyDrawing){
  input=syncSurveyAnchors(input);
  if(input.mode==='photo')return{drawing:input,issues:[] as SurveyDimensionIssue[],warnings:[] as string[]};
  const points=new Map(input.points.map(point=>[point.id,point]));
  const dimensions:SurveyDimension[]=input.dimensions.map(d=>d.source==='calculated'?{...d,value:null,source:undefined,calculatedFrom:undefined}: {...d});
  const manual=dimensions.filter(d=>valid(d.value));
  const issues:SurveyDimensionIssue[]=[],seen=new Set<string>();
  const issue=(ids:string[],message:string)=>{const unique=[...new Set(ids)],key=[...unique].sort().join('|');if(!seen.has(key)){seen.add(key);issues.push({ids:unique,message});}};
  for(const d of dimensions)if(d.value!==null&&!valid(d.value))issue([d.id],`${d.id}: introdu o valoare pozitivă în milimetri (maximum 10.000.000).`);
  const axisKey=(pointId:string,axis:Axis)=>{const point=points.get(pointId)!;return (axis==='horizontal'?point.x:point.y).toFixed(2);};
  const effective=(d:SurveyDimension):Axis|undefined=>{
    if(d.axis!=='distance')return d.axis;
    if(axisKey(d.a,'horizontal')===axisKey(d.b,'horizontal'))return 'vertical';
    if(axisKey(d.a,'vertical')===axisKey(d.b,'vertical'))return 'horizontal';
  };
  const build=(axis:Axis)=>{
    const graph=new Map<string,Edge[]>(),coordinates=[...new Set(input.points.map(p=>axisKey(p.id,axis)))];
    for(const key of coordinates)graph.set(key,[]);
    for(const d of manual.filter(d=>effective(d)===axis)){
      const a=axisKey(d.a,axis),b=axisKey(d.b,axis);
      if(a===b){issue([d.id],`${d.id}: capetele coincid pe axa aleasă. Verifică direcția cotei.`);continue;}
      const delta=Math.sign(Number(b)-Number(a))*d.value!;
      graph.get(a)!.push({to:b,delta,dimension:d.id});graph.get(b)!.push({to:a,delta:-delta,dimension:d.id});
    }
    const positions=new Map<string,number>(),component=new Map<string,string>(),bad=new Set<string>();
    for(const root of coordinates){
      if(positions.has(root))continue;positions.set(root,0);component.set(root,root);const queue=[root];
      for(let i=0;i<queue.length;i++)for(const edge of graph.get(queue[i])!){
        const expected=positions.get(queue[i])!+edge.delta;
        if(positions.has(edge.to)){if(Math.abs(positions.get(edge.to)!-expected)>TOLERANCE)bad.add(root);}
        else{positions.set(edge.to,expected);component.set(edge.to,root);queue.push(edge.to);}
      }
      const ordered=[...queue].sort((a,b)=>Number(a)-Number(b));
      for(let i=1;i<ordered.length;i++)if(positions.get(ordered[i])!<positions.get(ordered[i-1])!-TOLERANCE){
        bad.add(root);const ids=[...new Set(queue.flatMap(key=>graph.get(key)!.map(edge=>edge.dimension)))];
        issue(ids,`Cotele ${ids.join(', ')} inversează ordinea elementelor pe ${axis==='vertical'?'verticală':'orizontală'}. Verifică valorile și poziția punctelor (de exemplu, ușa nu poate depăși tavanul).`);break;
      }
    }
    const path=(a:string,b:string,excluded?:string)=>{
      if(a===b)return{delta:0,from:[] as string[]};
      const queue=[{key:a,delta:0,from:[] as string[]}],visited=new Set([a]);
      for(let i=0;i<queue.length;i++)for(const edge of graph.get(queue[i].key)||[]){
        if(edge.dimension===excluded||visited.has(edge.to))continue;
        const next={key:edge.to,delta:queue[i].delta+edge.delta,from:[...queue[i].from,edge.dimension]};
        if(edge.to===b)return{delta:next.delta,from:next.from};visited.add(edge.to);queue.push(next);
      }
      return null;
    };
    for(const d of manual.filter(d=>effective(d)===axis)){
      const a=axisKey(d.a,axis),b=axisKey(d.b,axis);if(a===b)continue;
      const other=path(a,b,d.id);if(!other)continue;const expected=Math.sign(Number(b)-Number(a))*other.delta;
      if(Math.abs(expected-d.value!)>TOLERANCE)issue([d.id,...other.from],`${d.id} (${d.label}): ai introdus ${number(d.value!)} mm; din ${other.from.join(', ')} rezultă ${number(expected)} mm.`);
    }
    return{path:(a:string,b:string)=>component.get(a)===component.get(b)&&!bad.has(component.get(a)!)?path(a,b):null};
  };
  const horizontal=build('horizontal'),vertical=build('vertical');
  const infer=(d:SurveyDimension)=>{
    const axis=effective(d);
    if(axis){const a=axisKey(d.a,axis),b=axisKey(d.b,axis);const result=(axis==='horizontal'?horizontal:vertical).path(a,b);return result?{value:Math.sign(Number(b)-Number(a))*result.delta,from:result.from}:null;}
    const x=horizontal.path(axisKey(d.a,'horizontal'),axisKey(d.b,'horizontal')),y=vertical.path(axisKey(d.a,'vertical'),axisKey(d.b,'vertical'));
    if(x&&y)return{value:Math.hypot(x.delta,y.delta),from:[...new Set([...x.from,...y.from])]};
    const same=manual.find(other=>other.id!==d.id&&other.axis==='distance'&&(other.a===d.a&&other.b===d.b||other.a===d.b&&other.b===d.a));
    return same?{value:same.value!,from:[same.id]}:null;
  };
  for(const d of dimensions){
    const result=infer(d);
    if(d.value!==null){
      if(d.axis==='distance'&&!effective(d)&&result&&Math.abs(result.value-d.value)>TOLERANCE)issue([d.id,...result.from],`${d.id} (${d.label}): ai introdus ${number(d.value)} mm; din ${result.from.join(', ')} rezultă ${number(result.value)} mm.`);
    }
  }
  for(const d of dimensions){
    if(d.value!==null)continue;const result=infer(d);
    if(result&&result.from.length&&!issues.some(issue=>issue.ids.some(id=>result.from.includes(id)))&&valid(rounded(result.value))){d.value=rounded(result.value);d.source='calculated';d.calculatedFrom=[...new Set(result.from)];}
  }
  const changed=JSON.stringify(dimensions)!==JSON.stringify(input.dimensions);
  return{drawing:{...input,dimensions,confirmed:changed?false:input.confirmed},issues,warnings:issues.map(issue=>issue.message)};
}

export function setSurveyDimensionValue(drawing:SurveyDrawing,id:string,value:number|null){
  return reconcileSurveyDimensions({...drawing,confirmed:false,dimensions:drawing.dimensions.map(d=>d.id===id?{...d,value,source:'manual',calculatedFrom:undefined,required:value!==null?true:d.required}:d)}).drawing;
}
