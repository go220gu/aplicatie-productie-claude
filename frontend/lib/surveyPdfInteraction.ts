import {PDFArray,PDFDict,PDFDocument,PDFHexString,PDFName} from 'pdf-lib';
export type SurveyPdfBox={page:number;x:number;y:number;w:number;h:number};
export type SurveyPdfNavigation={links:(SurveyPdfBox&{target:string;selection?:string;toggleLayer?:string})[];photos:Record<string,SurveyPdfBox>;highlights:Record<string,{photo:string;letter:string;boxes:SurveyPdfBox[];photoBox?:SurveyPdfBox;tableBoxes?:SurveyPdfBox[];layer?:string}>;layers?:Record<string,{photo:string;page:number;kind:'dimensions'|'surfaces'|'callouts';visible:boolean}>};
/** Standard PDF optional-content actions. No document JavaScript or remote resources. */
export async function interactiveSurveyPdf(bytes:Uint8Array,info:SurveyPdfNavigation){
  const doc=await PDFDocument.load(bytes),context=doc.context,pages=doc.getPages(),unit=72/25.4;
  // Fit the complete sheet, rather than a photograph, row or fixed zoom.
  const fitPage=(page:number)=>context.obj([pages[page-1].ref,PDFName.of('Fit')]);
  if(pages.length){doc.catalog.set(PDFName.of('OpenAction'),fitPage(1));doc.catalog.set(PDFName.of('PageLayout'),PDFName.of('SinglePage'));}
  const groups=new Map(Object.entries(info.highlights).map(([key,value])=>[key,context.register(context.obj({Type:'OCG',Name:PDFHexString.fromText(`Cota ${value.letter}`),Usage:{Print:{PrintState:'OFF'}}}))]));
  const layers=new Map(Object.entries(info.layers||{}).map(([key,value])=>[key,context.register(context.obj({Type:'OCG',Name:PDFHexString.fromText(`${value.kind==='dimensions'?'Cote':value.kind==='surfaces'?'Suprafețe':'Mențiuni'} · ${value.photo}`)}))]));
  if(groups.size||layers.size)doc.catalog.set(PDFName.of('OCProperties'),context.obj({OCGs:[...groups.values(),...layers.values()],D:{BaseState:'OFF',ON:[...layers.entries()].filter(([key])=>info.layers![key].visible).map(([,ref])=>ref),OFF:[...groups.values(),...[...layers.entries()].filter(([key])=>!info.layers![key].visible).map(([,ref])=>ref)],Order:[...layers.values()]}}));
  for(const [name,value] of Object.entries(info.layers||{})){
    const page=pages[value.page-1],resources=page.node.Resources()||context.obj({}),properties=resources.lookupMaybe(PDFName.of('Properties'),PDFDict)||context.obj({});page.node.set(PDFName.of('Resources'),resources);resources.set(PDFName.of('Properties'),properties);properties.set(PDFName.of(name),layers.get(name)!);
  }
  let serial=0;
  for(const [key,value] of Object.entries(info.highlights)){
    const ref=groups.get(key)!,name=`SurveyHighlight${serial++}`;
    for(const box of value.boxes){const page=pages[box.page-1],resources=page.node.Resources()||context.obj({}),properties=resources.lookupMaybe(PDFName.of('Properties'),PDFDict)||context.obj({});page.node.set(PDFName.of('Resources'),resources);resources.set(PDFName.of('Properties'),properties);properties.set(PDFName.of(name),ref);
      const x=box.x*unit-1,y=page.getHeight()-(box.y+box.h)*unit-1,w=box.w*unit+2,h=box.h*unit+2;
      const stream=context.flateStream(`q\n/OC /${name} BDC\n1 0.55 0 RG\n2 w\n${x} ${y} ${w} ${h} re S\nEMC\nQ`);page.node.addContentStream(context.register(stream));
    }
  }
  for(let i=0;i<pages.length;i++){
    const page=pages[i],entries=info.links.filter(link=>link.page===i+1),annotations=page.node.Annots();let cursor=0;
    if(!annotations){if(entries.length)throw Error('Lipsesc adnotările raportului.');continue;}
    for(let n=0;n<annotations.size();n++){
      const annotation=annotations.lookup(n,PDFDict);if(annotation.get(PDFName.of('Subtype'))?.toString()!=='/Link')continue;
      const entry=entries[cursor++];if(!entry)throw Error('Legături PDF inconsistente.');
      if(entry.toggleLayer){
        const layer=layers.get(entry.toggleLayer);if(!layer)throw Error('Stratul PDF nu există.');
        const layerInfo=info.layers![entry.toggleLayer],photo=info.photos[layerInfo.photo],siblings=Object.entries(info.highlights).filter(([,h])=>h.photo===layerInfo.photo).map(([key])=>groups.get(key)!);
        const action=context.obj({S:'SetOCGState',State:[PDFName.of('Toggle'),layer,PDFName.of('OFF'),...siblings],PreserveRB:true});
        if(photo&&photo.page!==entry.page)action.set(PDFName.of('Next'),context.obj({S:'GoTo',D:fitPage(photo.page)}));
        annotation.delete(PDFName.of('Dest'));annotation.set(PDFName.of('A'),action);annotation.set(PDFName.of('H'),PDFName.of('N'));continue;
      }
      let destination=annotation.lookup(PDFName.of('Dest'),PDFArray);
      const photo=info.photos[entry.target];
      let samePage=false;
      if(entry.selection){
        const highlight=info.highlights[entry.selection];if(!highlight)throw Error('Cota nu are evidențiere PDF.');
        // A surface may have no drawn outline. Its first box is then a table
        // row, not a photo label. Table links must still return to the photo.
        const box=photo?(highlight.photoBox||photo):(highlight.tableBoxes?.[0]||highlight.boxes.at(-1)!);
        samePage=box.page===entry.page;
        destination=fitPage(box.page);
      }else if(photo){destination=fitPage(photo.page);}else{const page=pages.findIndex(p=>p.ref.toString()===destination.get(0)?.toString());if(page>=0)destination=fitPage(page+1);}
      let action=context.obj({S:'GoTo',D:destination});
      if(entry.selection){const selected=info.highlights[entry.selection],group=groups.get(entry.selection);if(!selected||!group)throw Error('Cota nu are evidențiere PDF.');const siblings=Object.entries(info.highlights).filter(([,h])=>h.photo===selected.photo).map(([key])=>groups.get(key)!);const layer=selected.layer?layers.get(selected.layer):undefined;const highlight=context.obj({S:'SetOCGState',State:[PDFName.of('OFF'),...siblings,PDFName.of('ON'),group,...(layer?[layer]:[])],PreserveRB:true});if(!samePage)highlight.set(PDFName.of('Next'),action);action=highlight;}
      if(entry.selection&&!photo){const name=info.highlights[entry.selection]?.layer,layer=name?layers.get(name):undefined;if(layer)annotation.set(PDFName.of('OC'),layer);}
      annotation.delete(PDFName.of('Dest'));annotation.set(PDFName.of('A'),action);annotation.set(PDFName.of('H'),PDFName.of('N'));
    }
    if(cursor!==entries.length)throw Error('Nu au fost asociate toate legăturile PDF.');
  }
  return doc.save();
}
