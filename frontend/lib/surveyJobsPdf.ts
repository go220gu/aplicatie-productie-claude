import {photoViewCrop} from './surveyPhotoGestures';
import {detailLegend,cropIntersects} from './surveyPhotoDetails';
import {surveyReportPhotoOrder} from './surveyDetailPdf';
import {drawSurveySymbolPdf} from './surveySymbolPdf';
import {surfaceLabelPoint,surfaceAreaText,validatePhotoSurfaces} from './surveyPhotoSurfaces';
import {calloutLabel,calloutLayout,validatePhotoCallouts} from './surveyPhotoCallouts';
import {surveyDimensionLayout} from './surveyDimensionLayout';
import {jsPDF} from './limba/jspdf';
import autoTable from './limba/autotable';
import {surveyJobAsset} from './surveyJobsClient';
import {loadSurveyPdfFonts} from './surveyReportPdf';
import {surveyDeadline,dimensionValue,type SurveyJob,type SurveyJobPhoto} from './surveyJobs';
import {interactiveSurveyPdf,type SurveyPdfNavigation} from './surveyPdfInteraction';
const navigation=new WeakMap<jsPDF,SurveyPdfNavigation>();
export async function buildInteractiveSurveyPdf(doc:jsPDF){const info=navigation.get(doc);if(!info)throw Error('Lipsesc legăturile raportului.');return interactiveSurveyPdf(new Uint8Array(doc.output('arraybuffer')),info);}
export async function makeSurveyJobPdf(job:SurveyJob,photos:SurveyJobPhoto[]){
  if(!photos.length)throw Error('Adaugă cel puțin o fotografie înainte de export.');
  const fonts=await loadSurveyPdfFonts(),images:Record<string,string>={};
  for(const photo of photos){const url=await surveyJobAsset(job.id,`image/${photo.id}`,AbortSignal.timeout(20000));try{const blob=await(await fetch(url)).blob();images[photo.id]=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(Error('Fotografia nu poate fi pregătită pentru raport.'));reader.readAsDataURL(blob);});}finally{URL.revokeObjectURL(url);}}
  const bytes=await buildInteractiveSurveyPdf(buildSurveyJobPdf(job,photos,images,fonts));
  return {save(filename:string){const url=URL.createObjectURL(new Blob([bytes as BlobPart],{type:'application/pdf'})),anchor=document.createElement('a');anchor.href=url;anchor.download=filename;document.body.appendChild(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}};
}
export function buildSurveyJobPdf(job:SurveyJob,photos:SurveyJobPhoto[],images:Record<string,string>,fonts?:{regular:string;bold:string}){
  const report=surveyReportPhotoOrder(photos),orderedPhotos=report.photos;
  const doc=new jsPDF({unit:'mm',format:'a4'}),family=fonts?'SurveyReport':'helvetica';
  doc.setDisplayMode('fullpage','single');
  if(fonts){doc.addFileToVFS('SurveyReportRegular.ttf',fonts.regular);doc.addFont('SurveyReportRegular.ttf',family,'normal');doc.addFileToVFS('SurveyReportBold.ttf',fonts.bold);doc.addFont('SurveyReportBold.ttf',family,'bold');}
  const text=(s:string)=>fonts?s:s.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const font=(size:number,bold=false)=>{doc.setFont(family,bold?'bold':'normal');doc.setFontSize(size);};
  const heading=(subtitle:string)=>{const width=doc.internal.pageSize.getWidth();doc.setFillColor(15,35,57);doc.rect(0,0,width,27,'F');doc.setTextColor(255);font(15,true);doc.text('RAPORT DE RELEVEU',14,12);font(9);doc.text(text(subtitle).slice(0,110),14,20);doc.setTextColor(30,41,59);};
  type Destination={page:number};
  const targets=new Map<string,Destination>(),info:SurveyPdfNavigation={links:[],photos:{},highlights:{},layers:{}},links=info.links;
  const link=(x:number,y:number,w:number,h:number,target:string,selection?:string,toggleLayer?:string)=>links.push({page:doc.getCurrentPageInfo().pageNumber,x,y,w,h,target,selection,toggleLayer});
  const raw=(value:string)=>(doc.internal as typeof doc.internal&{write:(value:string)=>void}).write(value);
  heading(job.title);let y=39;
  const paragraph=(label:string,value:string)=>{if(!value)return;const lines=doc.splitTextToSize(text(`${label}: ${value}`),180) as string[];font(10);for(const line of lines){if(y>275){doc.addPage();heading(job.title+' · detalii');y=39;}doc.text(line,14,y);y+=5.5;}y+=3;};
  paragraph('Client',job.client);paragraph('Denumire',job.title);paragraph('Adresă',job.address||'');paragraph('Agent',job.agentName||'—');paragraph('Deadline',surveyDeadline(job));paragraph('Prioritate',job.priority);paragraph('Departamente',job.machines.join(', '));paragraph('Persoane',job.people.join(', '));paragraph('Comanda mamă',job.parentTitle||'');paragraph('Detalii',job.details);paragraph('Data raportului',new Date().toLocaleDateString('ro-RO',{timeZone:'Europe/Bucharest'}));
  y+=4;font(11,true);doc.text('Fotografii',14,y);y+=5;const cellW=56,cellH=45;
  orderedPhotos.forEach((photo,index)=>{if(index%3===0&&y+cellH>277){doc.addPage();heading(job.title+' · fotografii');y=39;}const col=index%3,x=14+col*63,image=images[photo.id];if(!image)throw Error('Lipsește o fotografie din raport.');const meta=doc.getImageProperties(image),scale=Math.min(cellW/meta.width,(cellH-8)/meta.height);doc.setDrawColor(220,228,239);doc.roundedRect(x,y,cellW,cellH,2,2);{const c=photoViewCrop(photo.data.view),bx=x+(cellW-meta.width*scale)/2,by=y+2,bw=meta.width*scale,bh=meta.height*scale;doc.saveGraphicsState();doc.rect(bx,by,bw,bh,null);doc.clip();doc.discardPath();doc.addImage(image,meta.fileType,bx-c.x*bw/c.w,by-c.y*bh/c.h,bw/c.w,bh/c.h);doc.restoreGraphicsState();}font(8);doc.text(text(photo.data.title||`Foto ${index+1} · ${photo.data.dimensions.length} cote`).slice(0,40),x+3,y+cellH-3);link(x,y,cellW,cellH,photo.id);if(col===2||index===orderedPhotos.length-1)y+=cellH+5;});
  orderedPhotos.forEach((photo,index)=>{
    const crop=photoViewCrop(photo.data.view),shown=detailLegend(photo,{...crop,shape:'rounded'}),zoom=photo.data.view?.zoom||1;
    const callouts=validatePhotoCallouts(photo.data.callouts),surfaces=validatePhotoSurfaces(photo.data.surfaces,photo.data.dimensions),image=images[photo.id];if(!image)throw Error('Lipsește o fotografie din raport.');const meta=doc.getImageProperties(image);doc.addPage('a4',meta.width/meta.height>1.3?'landscape':'portrait');heading(`${job.client} · ${job.title} · Foto ${index+1}`);targets.set(photo.id,{page:doc.getCurrentPageInfo().pageNumber});
    const pageW=doc.internal.pageSize.getWidth(),pageH=doc.internal.pageSize.getHeight();font(11,true);const titleLines=photo.data.title?doc.splitTextToSize(text(photo.data.title),pageW-28) as string[]:[],titleHeight=titleLines.length*5+(titleLines.length?3:0);if(titleLines.length)doc.text(titleLines,14,35);const area={x:14,y:44+titleHeight,w:pageW-28,h:pageH-112-titleHeight},scale=Math.min(area.w/meta.width,area.h/meta.height),frameW=meta.width*scale,frameH=meta.height*scale,frameX=area.x+(area.w-frameW)/2,frameY=area.y+(area.h-frameH)/2,w=frameW*zoom,h=frameH*zoom,x=frameX-crop.x*w,imgY=frameY-crop.y*h;

    const parent=report.parents.get(photo.id);if(parent){font(8,true);doc.setTextColor(8,145,178);doc.text(text(`D${parent.index+1} · Înapoi la fotografia principală`),14,30);link(14,26,100,6,parent.parent.id);}
    info.photos[photo.id]={page:doc.getCurrentPageInfo().pageNumber,x:frameX,y:frameY,w:frameW,h:frameH};
    const clippedBox=(bx:number,by:number,bw:number,bh:number)=>{const left=Math.max(frameX,bx),top=Math.max(frameY,by),right=Math.min(frameX+frameW,bx+bw),bottom=Math.min(frameY+frameH,by+bh);return right>left&&bottom>top?{page:doc.getCurrentPageInfo().pageNumber,x:left,y:top,w:right-left,h:bottom-top}:undefined;};
    const dimensionLayer=`SurveyDimensions${index}`,surfaceLayer=`SurveySurfaces${index}`,calloutLayer=`SurveyCallouts${index}`,photoPage=doc.getCurrentPageInfo().pageNumber;
    info.layers![dimensionLayer]={photo:photo.id,page:photoPage,kind:'dimensions',visible:true};info.layers![surfaceLayer]={photo:photo.id,page:photoPage,kind:'surfaces',visible:false};if(callouts.length)info.layers![calloutLayer]={photo:photo.id,page:photoPage,kind:'callouts',visible:true};
    const drawVisibilityControls=(top:number)=>{for(const [i,name,label] of [[0,dimensionLayer,'Arată / ascunde cote'],[1,surfaceLayer,'Arată / ascunde suprafețe'],...(callouts.length?[[2,calloutLayer,'Arată / ascunde mențiuni']] as const:[])] as const){const controlW=(pageW-32)/3,bx=14+i*(controlW+2),by=top;doc.setFillColor(238,242,255);doc.setDrawColor(165,180,252);doc.roundedRect(bx,by,controlW,7,1,1,'FD');font(7);doc.setTextColor(67,56,202);doc.text(text(label),bx+2,by+4.7);link(bx,by,controlW,7,photo.id,undefined,name);}};
    drawVisibilityControls(35+titleHeight);
    doc.saveGraphicsState();doc.rect(frameX,frameY,frameW,frameH,null);doc.clip();doc.discardPath();doc.addImage(image,meta.fileType,x,imgY,w,h);
    raw(`/OC /${dimensionLayer} BDC`);
    shown.dimensions.forEach(d=>{
      const layout=surveyDimensionLayout(d,w,h,3.8),draw=(a:{x:number;y:number},b:{x:number;y:number})=>doc.line(x+a.x,imgY+a.y,x+b.x,imgY+b.y);
      if(layout.extended){doc.setDrawColor(255);doc.setLineWidth(.7);draw(layout.a,layout.start);draw(layout.b,layout.end);doc.setDrawColor(129,140,248);doc.setLineWidth(.2);draw(layout.a,layout.start);draw(layout.b,layout.end);}
      if(layout.labelLeader){doc.setDrawColor(129,140,248);doc.setLineWidth(.2);doc.setLineDashPattern([.8,.6],0);draw(layout.labelLeader.start,layout.labelLeader.end);doc.setLineDashPattern([],0);}
      doc.setDrawColor(255);doc.setLineWidth(.9);draw(layout.haloStart,layout.haloEnd);
      doc.setDrawColor(79,70,229);doc.setLineWidth(.35);doc.setLineDashPattern([1,1],0);draw(layout.lineStart,layout.lineEnd);doc.setLineDashPattern([],0);
      doc.setFillColor(79,70,229);doc.setDrawColor(30,27,75);doc.setLineWidth(.15);
      for(const [a,b,c] of layout.arrows)doc.triangle(x+a.x,imgY+a.y,x+b.x,imgY+b.y,x+c.x,imgY+c.y,'FD');
      const lx=x+layout.label.x,ly=imgY+layout.label.y;doc.setFillColor(255,255,255);doc.setDrawColor(165,180,252);doc.roundedRect(lx-3.2,ly-2.7,6.4,5.4,.8,.8,'FD');doc.setTextColor(67,56,202);font(10,true);doc.text(d.letter,lx,ly+1.1,{align:'center'});
      const key=`${photo.id}:${d.id}`,photoBox=clippedBox(lx-3.5,ly-3,7,6);info.highlights[key]={photo:photo.id,letter:d.letter,layer:dimensionLayer,photoBox,tableBoxes:[],boxes:photoBox?[photoBox]:[]};if(photoBox)link(photoBox.x,photoBox.y,photoBox.w,photoBox.h,key,key);
    });
    raw('EMC');
    raw(`/OC /${surfaceLayer} BDC`);
    for(const surface of surfaces.filter(s=>shown.surfaces.some(v=>v.id===s.id))){
      const key=`${photo.id}:${surface.id}`;
      if(surface.showLegend)info.highlights[key]={photo:photo.id,letter:surface.label,layer:surfaceLayer,boxes:[],tableBoxes:[]};
      if(!surface.polygon.length)continue;
      const rgb=[1,3,5].map(i=>parseInt(surface.color.slice(i,i+2),16)),points=surface.polygon.map(p=>({x:x+p.x*w,y:imgY+p.y*h})),first=points[0];
      doc.saveGraphicsState();doc.setGState(doc.GState({opacity:.25}));doc.setFillColor(rgb[0],rgb[1],rgb[2]);doc.setDrawColor(rgb[0],rgb[1],rgb[2]);doc.setLineWidth(.5);doc.lines([...points.slice(1).map((p,i)=>[p.x-points[i].x,p.y-points[i].y]),[first.x-points.at(-1)!.x,first.y-points.at(-1)!.y]],first.x,first.y,[1,1],'FD',true);doc.restoreGraphicsState();
      const center=surfaceLabelPoint(surface.polygon),lx=x+center.x*w,ly=imgY+center.y*h;
      doc.setFillColor(255,255,255);doc.setDrawColor(rgb[0],rgb[1],rgb[2]);doc.roundedRect(lx-4,ly-3,8,6,1,1,'FD');font(10,true);doc.setTextColor(15,35,57);doc.text(surface.label,lx,ly+1.1,{align:'center'});
      if(surface.showLegend){const photoBox=clippedBox(lx-4.5,ly-3.5,9,7);if(photoBox){info.highlights[key].photoBox=photoBox;info.highlights[key].boxes.push(photoBox);link(photoBox.x,photoBox.y,photoBox.w,photoBox.h,key,key);}}
    }
    raw('EMC');
    if(callouts.length)raw(`/OC /${calloutLayer} BDC`);
    callouts.forEach((callout,calloutIndex)=>{if(!shown.callouts.some(c=>c.id===callout.id))return;
      const {points,arrow,label}=calloutLayout(callout,w,h,3.8),key=`${photo.id}:${callout.id}`,name=calloutLabel(calloutIndex,callouts.length,callout.symbol);
      doc.setDrawColor(255);doc.setLineWidth(.9);for(let n=1;n<points.length;n++)doc.line(x+points[n-1].x,imgY+points[n-1].y,x+points[n].x,imgY+points[n].y);
      doc.setDrawColor(180,83,9);doc.setLineWidth(.4);for(let n=1;n<points.length;n++)doc.line(x+points[n-1].x,imgY+points[n-1].y,x+points[n].x,imgY+points[n].y);
      doc.setFillColor(217,119,6);doc.setDrawColor(120,53,15);doc.setLineWidth(.15);doc.triangle(x+arrow[0].x,imgY+arrow[0].y,x+arrow[1].x,imgY+arrow[1].y,x+arrow[2].x,imgY+arrow[2].y,'FD');
      const lx=x+label.x,ly=imgY+label.y;doc.setFillColor(255,251,235);doc.setDrawColor(180,83,9);doc.roundedRect(lx-3.5,ly-2.8,7,5.6,1,1,'FD');doc.setTextColor(146,64,14);drawSurveySymbolPdf(doc,callout.symbol,lx,ly,3.8);if(callouts.length>1){font(6,true);doc.text(String(calloutIndex+1),lx+2.3,ly+1.8);}
      const photoBox=clippedBox(lx-3.8,ly-3,7.6,6);info.highlights[key]={photo:photo.id,letter:name,layer:calloutLayer,photoBox,tableBoxes:[],boxes:photoBox?[photoBox]:[]};if(photoBox)link(photoBox.x,photoBox.y,photoBox.w,photoBox.h,key,key);
    });
    if(callouts.length)raw('EMC');
    (photo.data.details||[]).forEach((detail,detailIndex)=>{if(!cropIntersects({...crop,shape:'rounded'},detail.points))return;
      const child=orderedPhotos.find(p=>p.id===detail.photoId);if(!child)throw Error('Lipsește fotografia de detaliu.');
      const layout=calloutLayout({id:detail.id,text:'Detaliu',points:detail.points},w,h,4);
      doc.setDrawColor(255);doc.setLineWidth(.9);for(let n=1;n<layout.points.length;n++)doc.line(x+layout.points[n-1].x,imgY+layout.points[n-1].y,x+layout.points[n].x,imgY+layout.points[n].y);doc.setDrawColor(8,145,178);doc.setLineWidth(.35);for(let n=1;n<layout.points.length;n++)doc.line(x+layout.points[n-1].x,imgY+layout.points[n-1].y,x+layout.points[n].x,imgY+layout.points[n].y);
      const lx=x+layout.label.x,ly=imgY+layout.label.y;doc.setFillColor(236,254,255);doc.setDrawColor(8,145,178);doc.circle(lx,ly,4,'FD');doc.circle(lx-.5,ly-.5,1.4);doc.line(lx+.6,ly+.6,lx+2.1,ly+2.1);font(8,true);doc.setTextColor(14,116,144);doc.text(`D${detailIndex+1}`,lx,ly+7,{align:'center'});const hit=clippedBox(lx-4,ly-4,8,11);if(hit)link(hit.x,hit.y,hit.w,hit.h,child.id);
    });
    doc.restoreGraphicsState();
    const legendRows=[...shown.dimensions.map(d=>({id:d.id,label:d.letter,name:d.name,value:dimensionValue(d),notes:d.notes||''})),...surfaces.filter(s=>s.showLegend&&shown.surfaces.some(v=>v.id===s.id)).map(s=>({id:s.id,label:s.label,name:s.name,value:surfaceAreaText(s.area),notes:s.source.kind==='formula'?`${surfaces.find(v=>v.id===s.source.a)?.label} ${s.source.operation==='add'?'+':'−'} ${surfaces.find(v=>v.id===s.source.b)?.label}`:'L × l'})),...callouts.flatMap((callout,i)=>shown.callouts.some(c=>c.id===callout.id)?[{id:callout.id,label:calloutLabel(i,callouts.length,callout.symbol),name:'Mențiune',value:'—',notes:callout.text}]:[])];
    font(8);doc.setTextColor(100,116,139);doc.text(text('Litera evidențiază reperul. Dacă navigarea nu pornește, folosește săgeata din tabel.'),14,area.y+area.h+4);
    autoTable(doc,{rowPageBreak:'avoid',startY:area.y+area.h+7,head:[['Reper','Denumire','Valoare','Observații']],body:legendRows.length?legendRows.map(row=>[row.label,text(row.name),text(row.value),text(row.notes)]):[['—','Fără cote sau suprafețe','—','']],margin:{left:14,right:14,top:48,bottom:17},willDrawPage:()=>{if(doc.getCurrentPageInfo().pageNumber!==photoPage){heading(`${job.client} · Foto ${index+1} · legenda continuă`);drawVisibilityControls(35);}},styles:{font:family,fontSize:10,cellPadding:2},headStyles:{fillColor:[15,35,57]},columnStyles:{0:{cellWidth:18,fontStyle:'bold',textColor:[67,56,202],fillColor:[238,242,255]},2:{cellWidth:32},3:{cellWidth:(pageW-28)*.34}},willDrawCell:data=>{if(data.section==='body'&&data.column.index===0&&legendRows.some(row=>row.label===String(data.cell.raw)&&callouts.some(c=>c.id===row.id))){data.cell.text=[];return;}if(data.section==='body'&&data.column.index===0&&data.row.index<0&&legendRows.some(row=>row.label===String(data.cell.raw)))data.cell.text=[String(data.cell.raw)];},didDrawCell:data=>{
      if(data.section!=='body'||data.column.index!==0)return;
      const dimension=legendRows.find(row=>row.label===String(data.cell.raw));if(!dimension)return;
      const mention=callouts.find(c=>c.id===dimension.id);if(mention){doc.setDrawColor(146,64,14);drawSurveySymbolPdf(doc,mention.symbol,data.cell.x+4,data.cell.y+Math.min(data.cell.height/2,4),3.5);if(callouts.length>1){font(7,true);doc.setTextColor(146,64,14);doc.text(String(callouts.findIndex(c=>c.id===mention.id)+1),data.cell.x+6,data.cell.y+Math.min(data.cell.height/2,4)+1.5);}}
      const key=`${photo.id}:${dimension.id}`,page=doc.getCurrentPageInfo().pageNumber,box={page,x:data.cell.x,y:data.cell.y,w:doc.internal.pageSize.getWidth()-28,h:data.cell.height};
      if(!targets.has(key))targets.set(key,{page});
      info.highlights[key].boxes.push(box);info.highlights[key].tableBoxes!.push(box);
      // autoTable can repeat a cell when a long note splits a row. Every
      // rendered letter needs a link, not only the first fragment of the row.
      const continuation=page!==photoPage;
      link(data.cell.x,data.cell.y,data.cell.width-(continuation?6:0),data.cell.height,photo.id,key);
      if(continuation){
        // A separate plain GoTo link also works in readers that execute only
        // the first action in a SetOCGState → GoTo chain.
        const ax=data.cell.x+data.cell.width-3,ay=data.cell.y+Math.min(data.cell.height/2,4.5);
        doc.setDrawColor(79,70,229);doc.setLineWidth(.3);doc.line(ax-1.2,ay+1.2,ax+1.2,ay-1.2);doc.line(ax-1,ay-1.2,ax+1.2,ay-1.2);doc.line(ax+1.2,ay-1.2,ax+1.2,ay+1);
        link(data.cell.x+data.cell.width-6,data.cell.y,6,data.cell.height,photo.id);
      }
    }});

  });
  for(const entry of links){const target=targets.get(entry.target);if(target){doc.setPage(entry.page);doc.link(entry.x,entry.y,entry.w,entry.h,{pageNumber:target.page,magFactor:'Fit'});}}
  for(let page=1;page<=doc.getNumberOfPages();page++){doc.setPage(page);doc.setTextColor(100,116,139);font(8);doc.text(text(`Cote în mm · suprafețe în m² · măsurători manuale · ${page}/${doc.getNumberOfPages()}`),14,doc.internal.pageSize.getHeight()-8);}
  navigation.set(doc,info);
  return doc;
}
