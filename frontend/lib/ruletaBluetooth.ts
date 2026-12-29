/** Legătura directă cu ruleta SOLA METEC, prin Bluetooth-ul browserului (Chrome sau Edge pe Android și Windows; pe iPhone și iPad, extensia beacio în Safari sau browserul Bluefy, care pun la dispoziție aceeași interfață).
 *  Folosim numai canalul de măsurători. Serviciul f000ffc0-… este actualizarea programului intern al ruletei și nu trebuie atins. */
const uuid=(n:string)=>`0000${n}-0000-1000-8000-00805f9b34fb`,SERVICIU=uuid('fff0'),MASURATORI=uuid('fff1'); // forma lungă: programele de pe iOS nu primesc toate numere scurte
type Caracteristica=EventTarget&{value?:DataView;startNotifications():Promise<unknown>};
type Aparat=EventTarget&{name?:string;gatt?:{connected:boolean;connect():Promise<{getPrimaryService(s:string):Promise<{getCharacteristic(c:string):Promise<Caracteristica>}>}>;disconnect():void}};
type Bluetooth={requestDevice(o:object):Promise<Aparat>};
export type StareRuleta={stare:'oprita'|'se_conecteaza'|'conectata'|'pierduta';nume:string;/** Cât arată banda acum, în mm; se schimbă în timp ce o tragi. */ viu:number|null;jurnal:string[]};
let stare:StareRuleta={stare:'oprita',nume:'',viu:null,jurnal:[]},rest='',aparat:Aparat|null=null;
const urmaresc=new Set<(s:StareRuleta)=>void>(),citesc=new Set<(mm:number)=>void>();
const pune=(nou:Partial<StareRuleta>)=>{stare={...stare,...nou};urmaresc.forEach(f=>f(stare));};
export const stareRuleta=()=>stare;
export const urmaresteRuleta=(f:(s:StareRuleta)=>void)=>{urmaresc.add(f);return()=>{urmaresc.delete(f);};};
export const ascultaRuleta=(f:(mm:number)=>void)=>{citesc.add(f);return()=>{citesc.delete(f);};};
const UNITATI:Record<string,number>={m:1000,ft:304.8,in:25.4,inch:25.4};
/** Ruleta trimite text, stabilit pe măsurători reale: banda „M 0.499 m F”, continuu; laserul „B 1 0.589 m B”, la apăsarea butonului.
 *  Mesajele care încep cu M sunt citiri live; restul sunt măsurători confirmate. Ce nu se potrivește întocmai nu se ghicește. */
export function decodeazaMetec(text:string):{mm:number;live:boolean}|null{
  const m=/^([A-Z])(?: \d+)? (\d+(?:\.\d+)?) ([a-z]+) [A-Z]$/.exec(text.trim().replace(/ +/g,' ')),unitate=m&&Object.hasOwn(UNITATI,m[3])?UNITATI[m[3]]:0;
  return m&&unitate?{mm:Math.round(Number(m[2])*unitate),live:m[1]==='M'}:null;
}
const primit=(e:Event)=>{const v=(e.target as Caracteristica|null)?.value;if(!v)return;rest+=String.fromCharCode(...new Uint8Array(v.buffer,v.byteOffset,v.byteLength));
  const randuri=rest.split('\n');rest=randuri.pop()!.slice(-100);
  for(const rand of randuri){const text=rand.trim(),citit=decodeazaMetec(text);if(!text)continue;
    if(!citit)pune({jurnal:[...stare.jurnal,text.replace(/[^\x20-\x7e]/g,c=>`<${c.charCodeAt(0).toString(16).padStart(2,'0')}>`)].slice(-200)});
    else if(citit.live){if(citit.mm!==stare.viu)pune({viu:citit.mm});}
    else{pune({viu:null});if(citit.mm>0)citesc.forEach(f=>f(citit.mm));}}};
const pierduta=(e:Event)=>{if(e.target===aparat)pune({stare:'pierduta',viu:null});};
const areBluetooth=()=>!!(navigator as unknown as {bluetooth?:Bluetooth}).bluetooth;
/** iPad-ul se prezintă ca Mac; îl trădează ecranul tactil. */
export const eIos=()=>typeof navigator!=='undefined'&&(/iPhone|iPad|iPod/.test(navigator.userAgent)||/Mac/.test(navigator.platform||navigator.userAgent)&&navigator.maxTouchPoints>1);
export const iosFaraRuleta=()=>eIos()&&!areBluetooth();
export function motivFaraBluetooth():string{
  if(typeof navigator==='undefined'||areBluetooth())return '';
  if(!window.isSecureContext)return 'Pentru ruletă, deschide aplicația prin adresa ei https, ca la scanarea codurilor.';
  return eIos()?'Pe iPhone și iPad ruleta are nevoie de un program ajutător gratuit. Apasă din nou „Conectează ruleta” pentru pași.':'Browserul nu permite legătura cu ruleta. Folosește Chrome sau Edge.';
}
/** Se cheamă numai la apăsarea unui buton: browserul arată lista aparatelor și cere acordul. */
export async function conecteazaRuleta(){
  const motiv=motivFaraBluetooth();if(motiv)throw Error(motiv);if(stare.stare==='se_conecteaza')return;
  const inainte=stare.stare;pune({stare:'se_conecteaza'});
  try{
    if(!aparat||inainte!=='pierduta'){const ales=await (navigator as unknown as {bluetooth:Bluetooth}).bluetooth.requestDevice({filters:[{namePrefix:'SOLA'}],optionalServices:[SERVICIU]});if(ales!==aparat){aparat?.removeEventListener('gattserverdisconnected',pierduta);ales.addEventListener('gattserverdisconnected',pierduta);aparat=ales;}}
    const canal=await (await (await aparat.gatt!.connect()).getPrimaryService(SERVICIU)).getCharacteristic(MASURATORI);
    canal.removeEventListener('characteristicvaluechanged',primit);canal.addEventListener('characteristicvaluechanged',primit);rest='';await canal.startNotifications();
    pune({stare:'conectata',nume:aparat.name||'Ruletă',jurnal:[]});
  }catch(e){
    const nume=(e as Error).name;if(nume==='NotFoundError'){pune({stare:inainte});return;}
    aparat?.gatt?.disconnect();pune({stare:'oprita'});aparat=null;throw Error('Ruleta nu s-a conectat. Verifică să fie pornită, cu Bluetooth activ, și închide aplicația SOLA dacă este deschisă.');
  }
}
export function deconecteazaRuleta(){const a=aparat;aparat=null;a?.gatt?.disconnect();pune({stare:'oprita',nume:'',viu:null});}
