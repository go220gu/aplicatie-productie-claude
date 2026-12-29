import {jsPDF} from './limba/jspdf';
import {reconcileSurveyDimensions} from './surveyDimensions';
import {surveyLayout,type SurveyDrawing,type SurveyItem,type SurveyProject} from './surveys';
import {surveyViews,SURVEY_VIEW_KINDS,type SurveyView} from './surveyViews';
import {surveyDimensionMark} from './surveyDiagram';
import {surveyTextLines} from './surveyManual';

type PdfFonts={regular:string;bold:string};
export async function loadSurveyPdfImages(items:SurveyItem[]){
  const {surveyPhotoURL}=await import('./surveysClient'),images:Record<string,string>={};
  for(const item of items){const indices=new Set(surveyViews(item.data).flatMap(v=>(v.drawing.shapes||[]).filter(s=>s.kind==='image').map(s=>s.photoIndex!)));
    for(const index of indices){const url=await surveyPhotoURL(item.id,AbortSignal.timeout(20000),index);try{const blob=await(await fetch(url)).blob();images[`${item.id}:${index}`]=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(Error('Imaginea nu a putut fi pregătită pentru PDF.'));reader.readAsDataURL(blob);});}finally{URL.revokeObjectURL(url);}}
  }return images;
}
export async function loadSurveyPdfFonts():Promise<PdfFonts>{
  const font=async(name:string)=>{const response=await fetch(`/fonts/open-sans/OpenSans-${name}.ttf`,{cache:'force-cache'});if(!response.ok)throw Error('Fonturile raportului nu au putut fi încărcate. Reîncearcă exportul.');const bytes=new Uint8Array(await response.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(binary);};
  const[regular,bold]=await Promise.all([font('Regular'),font('Bold')]);return{regular,bold};
}

export function exportSurveyPdf(project:SurveyProject,items:SurveyItem[],fonts?:PdfFonts,images:Record<string,string>={}){
  const entries=items.flatMap(item=>surveyViews(item.data).map(view=>({item,view:{...view,drawing:reconcileSurveyDimensions(view.drawing).drawing}})));
  if(!entries.length)throw Error('Nu există încă schițe salvate pentru export.');if(entries.length>200)throw Error('Un raport poate conține maximum 200 de schițe. Împarte releveul în rapoarte mai mici.');
  const doc=new jsPDF({unit:'mm',format:'a4'}),family=fonts?'SurveyOpenSans':'helvetica';
  if(fonts){doc.addFileToVFS('SurveyRegular.ttf',fonts.regular);doc.addFont('SurveyRegular.ttf',family,'normal');doc.addFileToVFS('SurveyBold.ttf',fonts.bold);doc.addFont('SurveyBold.ttf',family,'bold');}
  const text=(value:string)=>fonts?value:value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[șş]/g,'s').replace(/[țţ]/g,'t').replace(/[ȘŞ]/g,'S').replace(/[ȚŢ]/g,'T');
  const write=(value:string,x:number,y:number,options?:Parameters<jsPDF['text']>[3])=>doc.text(text(value),x,y,options);
  const font=(size:number,bold=false)=>{doc.setFont(family,bold?'bold':'normal');doc.setFontSize(size);};
  const rgb=(hex:string)=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)) as [number,number,number];
  const date=new Date().toLocaleDateString('ro-RO',{timeZone:'Europe/Bucharest'}),reference=`R-${project.id.toUpperCase()}`;
  const wrapped=(value:string,width:number)=>doc.splitTextToSize(text(value),width) as string[];
  const short=(value:string,width:number)=>{const lines=wrapped(value,width);return lines[0]+(lines.length>1?'…':'');};
  const heading=(title:string,subtitle:string,landscape=false)=>{
    doc.addPage('a4',landscape?'landscape':'portrait');const width=doc.internal.pageSize.getWidth();doc.setFillColor(15,23,42);doc.rect(0,0,width,27,'F');doc.setTextColor(255);font(14,true);write(short(title,width-28),14,12);font(9);write(short(subtitle,width-28),14,20);doc.setTextColor(30,41,59);
  };
  const cover=(page:number,continued=false)=>{
    doc.setPage(page);doc.setFillColor(15,23,42);doc.rect(0,0,210,77,'F');doc.setFillColor(8,145,178);doc.rect(14,18,3,39,'F');doc.setTextColor(165,243,252);font(10,true);write('RAPORT DE RELEVEU',23,24);doc.setTextColor(255);font(23,true);wrapped(project.title,170).slice(0,3).forEach((line,i)=>doc.text(line,23,39+i*11));
    doc.setTextColor(30,41,59);font(11,true);write(continued?'Cuprins · continuare':'Documentație de măsurători',14,91);
    if(!continued){font(10);write(short(project.client||'Locație / client nespecificat',180),14,102);doc.setTextColor(100,116,139);font(9);write(`${reference} · ${date}`,14,110);const counts=[`${items.length} elemente`,`${entries.length} schițe`,`${items.filter(item=>item.state==='final').length} finalizate`];counts.forEach((value,i)=>{doc.setFillColor(241,245,249);doc.roundedRect(14+i*62,119,57,15,2,2,'F');doc.setTextColor(15,23,42);font(10,true);write(value,19+i*62,129);});}
    doc.setTextColor(100,116,139);
  };
  cover(1);
  const tocSlots:{page:number;start:number;count:number}[]=[{page:1,start:148,count:11}];let remaining=entries.length-11;
  while(remaining>0){doc.addPage();const page=doc.getNumberOfPages();cover(page,true);tocSlots.push({page,start:105,count:16});remaining-=16;}
  const bookmarks:{label:string;kind:string;page:number}[]=[];
  const paragraph=(value:string,cursor:number,color:[number,number,number]=[71,85,105])=>{
    doc.setTextColor(...color);font(10);for(const line of wrapped(value,180)){if(cursor>278){heading('Observații · continuare',project.title);font(10);doc.setTextColor(...color);cursor=39;}doc.text(line,14,cursor);cursor+=5.5;}return cursor+3;
  };
  const drawSketch=(drawing:SurveyDrawing,item:SurveyItem)=>{
    const layout=surveyLayout(drawing),marks=drawing.dimensions.map((dimension,index)=>surveyDimensionMark(dimension,index,layout.points));
    const positions=[{x:0,y:0},...layout.points,...(drawing.shapes||[]).flatMap(s=>[{x:s.x,y:s.y},{x:s.x+s.width,y:s.y+s.height}]),...marks.flatMap(mark=>[{x:mark.x1,y:mark.y1},{x:mark.x2,y:mark.y2},{x:mark.labelX-mark.label.length*7,y:mark.labelY-26},{x:mark.labelX+mark.label.length*7,y:mark.labelY+7}])];
    const minX=Math.min(...positions.map(p=>p.x)),minY=Math.min(...positions.map(p=>p.y)),maxX=Math.max(...positions.map(p=>p.x)),maxY=Math.max(...positions.map(p=>p.y));
    const pageW=doc.internal.pageSize.getWidth(),pageH=doc.internal.pageSize.getHeight(),area={x:17,y:46,width:pageW-34,height:pageH-73},scale=Math.min(area.width/Math.max(1,maxX-minX),area.height/Math.max(1,maxY-minY)),ox=area.x+(area.width-(maxX-minX)*scale)/2-minX*scale,oy=area.y+(area.height-(maxY-minY)*scale)/2-minY*scale;
    const x=(value:number)=>ox+value*scale,y=(value:number)=>oy+value*scale,point=(id:string)=>layout.points.find(point=>point.id===id)!;
    doc.setDrawColor(226,232,240);doc.setFillColor(255,255,255);doc.roundedRect(10,38,pageW-20,pageH-59,3,3,'FD');
    for(const s of drawing.shapes||[]){
      doc.setDrawColor(...rgb(s.stroke));doc.setLineWidth(Math.max(.1,s.strokeWidth*scale));if(s.fill!=='none')doc.setFillColor(...rgb(s.fill));const style=s.fill==='none'?'S':'FD';
      if(s.kind==='image'){const image=images[`${item.id}:${s.photoIndex}`];if(!image)throw Error('Lipsește o imagine din raport. Reîncarcă imaginile și încearcă din nou.');const meta=doc.getImageProperties(image),ratio=Math.min(s.width/meta.width,s.height/meta.height),w=meta.width*ratio,h=meta.height*ratio;doc.addImage(image,meta.fileType,x(s.x+(s.width-w)/2),y(s.y+(s.height-h)/2),w*scale,h*scale);}
      if(s.kind==='rect')doc.rect(x(s.x),y(s.y),s.width*scale,s.height*scale,style);
      if(s.kind==='ellipse')doc.ellipse(x(s.x+s.width/2),y(s.y+s.height/2),s.width*scale/2,s.height*scale/2,style);
      if(s.kind==='text'){doc.setTextColor(...rgb(s.stroke));font(Math.max(7,Math.min(24,(s.fontSize||24)*scale*72/25.4)));const lines=surveyTextLines(s.text||'',s.width,s.fontSize||24);lines.slice(0,Math.max(1,Math.floor(s.height/(s.fontSize||24)/1.2))).forEach((line,i)=>write(line,x(s.x+4),y(s.y+(s.fontSize||24)*(i*1.2+1))));}
    }
    for(const line of drawing.lines){const a=point(line.a),b=point(line.b);doc.setDrawColor(...rgb(line.kind==='opening'?'#0284c7':line.kind==='detail'?'#94a3b8':'#0f172a'));doc.setLineWidth(line.kind==='outline'?0.55:0.3);doc.line(x(a.x),y(a.y),x(b.x),y(b.y));}
    for(const mark of marks){
      doc.setLineWidth(0.15);doc.setDrawColor(203,213,225);doc.line(x(mark.a.x),y(mark.a.y),x(mark.x1),y(mark.y1));doc.line(x(mark.b.x),y(mark.b.y),x(mark.x2),y(mark.y2));
      doc.setDrawColor(...rgb(mark.color));doc.setLineWidth(0.3);doc.setLineDashPattern(mark.color==='#f59e0b'?[1.5,1]:[],0);doc.line(x(mark.x1),y(mark.y1),x(mark.x2),y(mark.y2));doc.setLineDashPattern([],0);
      const angle=Math.atan2(mark.y2-mark.y1,mark.x2-mark.x1),arrow=(px:number,py:number,direction:number)=>{const a=angle+direction;doc.line(px,py,px+2*Math.cos(a+.45),py+2*Math.sin(a+.45));doc.line(px,py,px+2*Math.cos(a-.45),py+2*Math.sin(a-.45));};arrow(x(mark.x1),y(mark.y1),0);arrow(x(mark.x2),y(mark.y2),Math.PI);
      doc.setTextColor(...rgb(mark.color));font(Math.max(9,Math.min(13,23*scale*72/25.4)),true);const width=doc.getTextWidth(text(mark.label));doc.setFillColor(255,255,255);doc.rect(x(mark.labelX)-width/2-0.8,y(mark.labelY)-4.5,width+1.6,6,'F');write(mark.label,x(mark.labelX),y(mark.labelY),{align:'center'});
    }
    doc.setTextColor(100,116,139);font(8);write('Cote în mm · * calculată, de verificat · portocaliu: cotă necompletată · fotografie fără scară metrică',14,pageH-17);
  };
  const table=(view:SurveyView)=>{
    heading(`Fișă de cote · ${view.drawing.title}`,`${project.title} · ${SURVEY_VIEW_KINDS[view.kind]}`);let cursor=36;
    const columns=[14,31,116,146,178];
    const tableHeader=()=>{doc.setFillColor(15,23,42);doc.rect(14,cursor,182,10,'F');doc.setTextColor(255);font(9,true);['Cotă','Denumire','Valoare mm','Sursă','Necesară'].forEach((value,i)=>write(value,columns[i]+2,cursor+6.5));cursor+=10;};tableHeader();
    view.drawing.dimensions.forEach((dimension,index)=>{
      font(10);const label=wrapped(`${dimension.label}${dimension.origin==='field'?' [teren]':''}${dimension.notes?`\n${dimension.notes}`:''}`,80);let offset=0;
      while(offset<label.length){
        if(cursor+12>278){heading('Fișă de cote · continuare',view.drawing.title);cursor=36;tableHeader();}
        const chunk=label.slice(offset,offset+Math.max(1,Math.floor((278-cursor-5)/5))),height=Math.max(12,chunk.length*5+5);
        doc.setFillColor(...rgb(dimension.source==='calculated'?'#ecfeff':index%2?'#f1f5f9':'#ffffff'));doc.rect(14,cursor,182,height,'F');doc.setDrawColor(226,232,240);doc.line(14,cursor+height,196,cursor+height);doc.setTextColor(30,41,59);font(10,true);write(dimension.id,16,cursor+7);font(10);chunk.forEach((line,i)=>doc.text(line,33,cursor+7+i*5));
        doc.setTextColor(...rgb(dimension.source==='calculated'?'#0e7490':dimension.value===null?'#b45309':'#0f172a'));font(10,true);write(dimension.value===null?'—':String(dimension.value),118,cursor+7);font(8);write(dimension.source==='calculated'?'Calculată*':'Măsurată',148,cursor+7);write(dimension.required?'Da':'Nu',180,cursor+7);cursor+=height;offset+=chunk.length;
      }
    });
    cursor+=8;cursor=paragraph('* Cotele calculate rezultă din măsurătorile introduse și necesită verificare pe teren.',cursor);
    if(view.drawing.notes)cursor=paragraph(`Mențiuni și constatări: ${view.drawing.notes}`,cursor);
    for(const warning of [...view.drawing.warnings,...surveyLayout(view.drawing).warnings])cursor=paragraph(warning,cursor,[146,64,14]);
  };
  entries.forEach(({item,view},index)=>{
    const final=item.state==='final'&&view.drawing.confirmed;
    heading(`${String(index+1).padStart(2,'0')} · ${view.drawing.title}`,`${project.title} · ${SURVEY_VIEW_KINDS[view.kind]} · ${final?'FINALIZAT':'CIORNĂ'} · ${view.photoIndices.map(index=>`Foto ${index+1}`).join(', ')}`,view.drawing.mode!=='photo');
    bookmarks.push({label:view.drawing.title,kind:SURVEY_VIEW_KINDS[view.kind],page:doc.getNumberOfPages()});drawSketch(view.drawing,item);table(view);
  });
  for(const item of items){const notes=item.data.spatialNotes||[],questions=item.data.questions||[];if(!notes.length&&!questions.length)continue;heading('Observații și clarificări',item.data.drawing?.title||item.data.prompt);let cursor=39;
    for(const note of notes)cursor=paragraph(note,cursor);
    for(const question of questions){cursor=paragraph(`${question.blocking?'NECESITĂ CLARIFICARE: ':''}${question.text}`,cursor,[146,64,14]);if(question.photoRequest)cursor=paragraph(`Fotografie cerută: ${question.photoRequest}`,cursor);if(item.data.answers?.[question.id])cursor=paragraph(`Răspuns: ${item.data.answers[question.id]}`,cursor);}
  }
  let offset=0;for(const slot of tocSlots){doc.setPage(slot.page);font(11,true);doc.setTextColor(15,23,42);write('Cuprinsul schițelor',14,slot.start-7);for(let i=0;i<slot.count&&offset<bookmarks.length;i++,offset++){const row=bookmarks[offset],y=slot.start+i*11;doc.setTextColor(30,41,59);font(10);write(short(`${offset+1}. ${row.label}`,143),14,y);doc.setTextColor(100,116,139);font(8);write(row.kind,160,y);font(10,true);write(String(row.page),195,y,{align:'right'});doc.setDrawColor(226,232,240);doc.line(14,y+3,196,y+3);}}
  const pages=doc.getNumberOfPages();for(let page=1;page<=pages;page++){doc.setPage(page);const width=doc.internal.pageSize.getWidth(),height=doc.internal.pageSize.getHeight();doc.setDrawColor(226,232,240);doc.line(14,height-13,width-14,height-13);doc.setTextColor(100,116,139);font(8);write(`${reference} · ${date}`,14,height-7);write(`${page} / ${pages}`,width-14,height-7,{align:'right'});}
  doc.save(`Releveu-${text(project.title).replace(/[^a-zA-Z0-9_-]+/g,'-').slice(0,70)}.pdf`);
}
