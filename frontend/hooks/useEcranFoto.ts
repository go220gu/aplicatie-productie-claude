"use client";
import {useEffect,useRef} from 'react';
// Când a avut loc ultima acțiune care poate închide singură ecranul complet (atingere, întrebare, altă aplicație).
let ultima=0,pornitDeNoi=false;
const noteaza=()=>{ultima=Date.now();};
/** `confirm` scoate pagina din ecranul complet; fără notare, ieșirea ar părea o apăsare pe „înapoi”. */
export function intreaba(text:string){const raspuns=confirm(text);noteaza();return raspuns;}
/** Se cheamă dintr-o atingere. Pe calculator nu face nimic; unde browserul nu știe, rămâne fereastra obișnuită. */
export function intraPeTotEcranul(){
  const pagina=document.documentElement;
  if(document.fullscreenElement||!pagina.requestFullscreen||!matchMedia('(pointer: coarse)').matches)return;
  void pagina.requestFullscreen({navigationUI:'hide'}).then(()=>{pornitDeNoi=true;}).catch(()=>{});
}
type Inapoi=()=>boolean|Promise<boolean>;
/** Ecran complet cât timp fotografia e deschisă. Pe Android, „înapoi” iese întâi din ecranul complet fără să anunțe pagina: ieșirea nejustificată de altceva este „înapoi”. */
export function useEcranFoto(activ:boolean,inapoi:Inapoi){
  const ultim=useRef(inapoi);useEffect(()=>{ultim.current=inapoi;});
  useEffect(()=>{
    if(!activ)return;
    const pagina=document.documentElement;let complet=!!document.fullscreenElement,timp:ReturnType<typeof setTimeout>|undefined;pagina.dataset.foto='';
    const schimbat=()=>{
      const inainte=complet;complet=!!document.fullscreenElement;
      if(!inainte||complet||Date.now()-ultima<700)return;
      timp=setTimeout(()=>{if(document.visibilityState==='visible'&&document.hasFocus()&&!document.fullscreenElement&&Date.now()-ultima>700)void ultim.current();},200);
    };
    // Reintrarea se cere numai din atingerea fotografiei: pe un buton ar consuma gestul de care au nevoie camera și Bluetooth.
    const ridicat=(e:PointerEvent)=>{noteaza();if(e.target instanceof Element&&e.target.closest('svg[role="img"]'))intraPeTotEcranul();};
    document.addEventListener('fullscreenchange',schimbat);document.addEventListener('visibilitychange',noteaza);
    document.addEventListener('pointerdown',noteaza,true);document.addEventListener('pointerup',ridicat,true);document.addEventListener('keydown',noteaza,true);
    return()=>{
      clearTimeout(timp);document.removeEventListener('fullscreenchange',schimbat);document.removeEventListener('visibilitychange',noteaza);
      document.removeEventListener('pointerdown',noteaza,true);document.removeEventListener('pointerup',ridicat,true);document.removeEventListener('keydown',noteaza,true);
      delete pagina.dataset.foto;if(pornitDeNoi&&document.fullscreenElement===pagina)void document.exitFullscreen().catch(()=>{});pornitDeNoi=false;
    };
  },[activ]);
}
const nivel=()=>Number((history.state as {nivelReleveu?:number}|null)?.nivelReleveu)||0;
/** Ține istoricul browserului la adâncimea ecranului (listă, releveu, fotografie), ca „înapoi” să urce câte un nivel. `inapoi` întoarce false dacă ecranul a rămas deschis. */
export function useNivelInapoi(adancime:number,inapoi:Inapoi){
  const ultim=useRef({adancime,inapoi}),asteapta=useRef(false);
  const potriveste=useRef(()=>{
    if(asteapta.current)return;let acum=nivel();const dorit=ultim.current.adancime;
    if(acum>dorit){asteapta.current=true;history.go(dorit-acum);setTimeout(()=>{asteapta.current=false;},600);}
    else while(acum<dorit)history.pushState({nivelReleveu:++acum},'');
  });
  useEffect(()=>{ultim.current={adancime,inapoi};});
  useEffect(()=>{potriveste.current();},[adancime]);
  useEffect(()=>{
    const mutat=()=>{
      if(asteapta.current){asteapta.current=false;potriveste.current();return;}
      const acum=nivel(),dorit=ultim.current.adancime;
      if(acum<dorit)void Promise.resolve(ultim.current.inapoi()).then(iesit=>{if(!iesit)potriveste.current();});else if(acum>dorit)potriveste.current();
    };
    window.addEventListener('popstate',mutat);return()=>window.removeEventListener('popstate',mutat);
  },[]);
}
