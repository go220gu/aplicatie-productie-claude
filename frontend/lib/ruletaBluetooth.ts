/** Legătura directă cu ruleta SOLA METEC, prin Bluetooth-ul browserului (Chrome sau Edge, pe Android și Windows).
 *  Folosim numai canalul de măsurători. Serviciul f000ffc0-… este actualizarea programului intern al ruletei și nu trebuie atins. */
const SERVICIU=0xfff0,MASURATORI=0xfff1;
type Caracteristica=EventTarget&{value?:DataView;startNotifications():Promise<unknown>};
type Aparat=EventTarget&{name?:string;gatt?:{connected:boolean;connect():Promise<{getPrimaryService(s:number):Promise<{getCharacteristic(c:number):Promise<Caracteristica>}>}>;disconnect():void}};
type Bluetooth={requestDevice(o:object):Promise<Aparat>};
export type StareRuleta={stare:'oprita'|'se_conecteaza'|'conectata'|'pierduta';nume:string;jurnal:string[]};
let stare:StareRuleta={stare:'oprita',nume:'',jurnal:[]},aparat:Aparat|null=null;
const urmaresc=new Set<(s:StareRuleta)=>void>(),citesc=new Set<(mm:number)=>void>();
const pune=(nou:Partial<StareRuleta>)=>{stare={...stare,...nou};urmaresc.forEach(f=>f(stare));};
export const stareRuleta=()=>stare;
export const urmaresteRuleta=(f:(s:StareRuleta)=>void)=>{urmaresc.add(f);return()=>{urmaresc.delete(f);};};
export const ascultaRuleta=(f:(mm:number)=>void)=>{citesc.add(f);return()=>{citesc.delete(f);};};
/** Formatul mesajului nu este încă stabilit pe măsurători reale: până atunci nu ghicim nicio valoare. */
export function decodeazaMetec(octeti:Uint8Array):number|null{void octeti;return null;}
const primit=(e:Event)=>{const v=(e.target as Caracteristica).value;if(!v)return;const octeti=new Uint8Array(v.buffer,v.byteOffset,v.byteLength),hex=[...octeti].map(b=>b.toString(16).padStart(2,'0').toUpperCase()).join('-');
  const mm=decodeazaMetec(octeti);if(mm===null)pune({jurnal:[...stare.jurnal,`${new Date().toISOString().slice(11,23)}  ${hex}`].slice(-200)});else citesc.forEach(f=>f(mm));};
const pierduta=(e:Event)=>{if(e.target===aparat)pune({stare:'pierduta'});};
export function motivFaraBluetooth():string{
  if(typeof navigator==='undefined'||'bluetooth' in navigator)return '';
  if(!window.isSecureContext)return 'Pentru ruletă, deschide aplicația prin adresa ei https, ca la scanarea codurilor.';
  return /iPhone|iPad/.test(navigator.userAgent)?'iPhone și iPad nu permit legătura cu ruleta din browser. Scrie valorile de mână.':'Browserul nu permite legătura cu ruleta. Folosește Chrome sau Edge.';
}
/** Se cheamă numai la apăsarea unui buton: browserul arată lista aparatelor și cere acordul. */
export async function conecteazaRuleta(){
  const motiv=motivFaraBluetooth();if(motiv)throw Error(motiv);if(stare.stare==='se_conecteaza')return;
  const inainte=stare.stare;pune({stare:'se_conecteaza'});
  try{
    if(!aparat||inainte!=='pierduta'){const ales=await (navigator as unknown as {bluetooth:Bluetooth}).bluetooth.requestDevice({filters:[{namePrefix:'SOLA'}],optionalServices:[SERVICIU]});if(ales!==aparat){aparat?.removeEventListener('gattserverdisconnected',pierduta);ales.addEventListener('gattserverdisconnected',pierduta);aparat=ales;}}
    const canal=await (await (await aparat.gatt!.connect()).getPrimaryService(SERVICIU)).getCharacteristic(MASURATORI);
    canal.removeEventListener('characteristicvaluechanged',primit);canal.addEventListener('characteristicvaluechanged',primit);await canal.startNotifications();
    pune({stare:'conectata',nume:aparat.name||'Ruletă'});
  }catch(e){
    const nume=(e as Error).name;if(nume==='NotFoundError'){pune({stare:inainte});return;}
    aparat?.gatt?.disconnect();pune({stare:'oprita'});aparat=null;throw Error('Ruleta nu s-a conectat. Verifică să fie pornită, cu Bluetooth activ, și închide aplicația SOLA dacă este deschisă.');
  }
}
export function deconecteazaRuleta(){const a=aparat;aparat=null;a?.gatt?.disconnect();pune({stare:'oprita',nume:''});}
