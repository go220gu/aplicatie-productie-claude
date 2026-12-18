import { validateSurveyDrawing,type SurveyDrawing,type SurveyItem } from './surveys';
import { reconcileSurveyDimensions } from './surveyDimensions';
export const SURVEY_VIEW_KINDS={elevation:'Vedere',plan:'Plan',section:'Secțiune',detail:'Detaliu'};
export type SurveyView={id:string;kind:keyof typeof SURVEY_VIEW_KINDS;photoIndices:number[];drawing:SurveyDrawing};
export type SurveyQuestion={id:string;text:string;photoRequest:string;blocking:boolean};
const object=(value:unknown):Record<string,unknown>=>value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};
const validId=(value:unknown):value is string=>typeof value==='string'&&/^[a-zA-Z0-9_-]{1,32}$/.test(value);
const text=(value:unknown,max:number)=>{if(typeof value!=='string'||value.length>max)throw Error('Text invalid în răspunsul releveului.');return value;};
export const surveyPhotos=(item:Pick<SurveyItem,'photo'|'photos'>)=>[item.photo,...(Array.isArray(item.photos)?item.photos:[])].filter(Boolean).slice(0,3);
export function surveyViews(data:SurveyItem['data']):SurveyView[]{return Array.isArray(data.views)?data.views:data.drawing?[{id:'v1',kind:'elevation',photoIndices:[0],drawing:data.drawing}]:[];}
export function validateSurveyViews(value:unknown,photoCount:number):SurveyView[]{
  if(!Array.isArray(value)||value.length>6)throw Error('Poți salva maximum 6 schițe pentru un element.');const ids=new Set<string>();
  return value.map(value=>{const row=object(value);if(!validId(row.id)||ids.has(row.id)||!Object.hasOwn(SURVEY_VIEW_KINDS,String(row.kind))||!Array.isArray(row.photoIndices)||row.photoIndices.length>3||row.photoIndices.some(index=>!Number.isInteger(index)||index<0||index>=photoCount))throw Error('Schiță sau referință foto invalidă.');ids.add(row.id);const drawing=reconcileSurveyDimensions(validateSurveyDrawing(row.drawing)).drawing;if(drawing.shapes?.some(shape=>shape.kind==='image'&&shape.photoIndex!>=photoCount))throw Error('Imaginea folosită în schiță nu există.');return{id:row.id,kind:row.kind as SurveyView['kind'],photoIndices:[...new Set(row.photoIndices)] as number[],drawing};});
}
export function validateSurveyAnswers(value:unknown,questions:SurveyQuestion[]){const result:Record<string,string>={};if(value===undefined)return result;const row=object(value);if(Object.keys(row).some(id=>!questions.some(question=>question.id===id)))throw Error('Răspunde numai la întrebările afișate.');for(const question of questions)if(row[question.id]!==undefined)result[question.id]=text(row[question.id],1000).trim();return result;}
