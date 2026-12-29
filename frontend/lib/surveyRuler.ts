import {validatePhotoDimensions,surveyLetter,type PhotoDimension} from './surveyJobs';
type Point={x:number;y:number};
export const COTE_MAXIME=100;
export const esteMasurata=(d:PhotoDimension)=>d.value>0;
/** Cota trasă în modul ruletă: numai linia și litera; valoarea, denumirea și observațiile vin după. */
export function adaugaLinie(cote:PhotoDimension[],a:Point,b:Point,id:string){return validatePhotoDimensions([...cote,{id,letter:surveyLetter(cote.length),name:'',value:0,quick:true,a,b}]);}
/** Următoarea literă nemăsurată după cea dată, reluând de la început; gol când toate sunt măsurate. */
export function urmatoareaCota(cote:PhotoDimension[],dupa=''){const i=cote.findIndex(d=>d.id===dupa);return [...cote.slice(i+1),...cote.slice(0,i+1)].find(d=>!esteMasurata(d))?.id||'';}
/** Valoarea scrisă de mână, în milimetri. Gol înseamnă nemăsurat, `null` înseamnă greșit. */
export function valoareScrisa(text:string):number|null{const t=text.trim().replace(',','.');if(!t)return 0;const n=/^\d+(\.\d+)?$/.test(t)?Number(t):NaN;return n>0&&n<=10000000?n:null;}
export function schimbaCota(cote:PhotoDimension[],id:string,nou:Partial<Pick<PhotoDimension,'name'|'notes'|'value'>>){return validatePhotoDimensions(cote.map(d=>d.id===id?{...d,...nou}:d));}
export type Capat={id:string;punct:'a'|'b'};
/** Capătul de linie de sub deget; la colțuri comune are prioritate linia deja aleasă. Lățimea și înălțimea sunt ale fotografiei pe ecran. */
export function capatulApropiat(cote:PhotoDimension[],p:Point,latime:number,inaltime:number,raza:number,preferata?:string):Capat|null{
  const aproape=cote.flatMap(d=>(['a','b'] as const).map(punct=>({id:d.id,punct,departe:Math.hypot((d[punct].x-p.x)*latime,(d[punct].y-p.y)*inaltime)-(d.id===preferata?raza/3:0)}))).filter(c=>c.departe<=raza).sort((a,b)=>a.departe-b.departe)[0];
  return aproape?{id:aproape.id,punct:aproape.punct}:null;
}
export function mutaCapat(cote:PhotoDimension[],id:string,punct:'a'|'b',p:Point){return validatePhotoDimensions(cote.map(d=>d.id===id?{...d,[punct]:p}:d));}
