import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
import React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import * as renderer from '@react-pdf/renderer';
import {PDFDocument} from 'pdf-lib';
const root=path.resolve(import.meta.dirname,'..');
function load(file,imports={}) {
  const compiledModule={exports:{}};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,{module:compiledModule,exports:compiledModule.exports,require:name=>{assert(name in imports,name);return imports[name];},crypto:globalThis.crypto,Date,Intl,FormData,File,Blob,console});
  return compiledModule.exports;
}
const model=load('lib/standardProducts.ts');
const plain=value=>JSON.parse(JSON.stringify(value));
const product=()=>({...model.newProduct(),id:'product',collectionId:'products',collectionName:'produse_standard',archived:false,images:['cover.jpg'],name:'Display șină',baseQuantity:10,exchangeRate:5,markup:30,consumption:[
  {...model.newConsumption('materiale'),name:'PVC',quantity:2,price:10},
  {...model.newConsumption('ambalare'),name:'Cutie',quantity:1,price:50,currency:'RON'},
  {...model.newConsumption('procese'),name:'Pregătire',quantity:1,price:100,fixed:true},
]});
const quote=()=>({reference:'OF-TEST',date:'2026-10-27',validUntil:'2026-11-10',client:'Client Șerban',contact:'',issuer:'Flash Production',issuerDetails:'',currency:'EUR',exchangeRate:5,vat:0,delivery:'5 zile',payment:'Avans',notes:'',logo:'',lines:[model.quoteLine(product(),10,'EUR',5,[])]});
test('reference batch matches the existing RON/EUR consumption calculation',()=>{
  const p=product(),result=model.calculateProduct(p);
  assert.equal(result.cost,130);assert.equal(result.costPerUnit,13);assert.equal(result.unitPrice,16.9);
  assert.deepEqual(plain(result.groups),{materiale:20,procese:100,ambalare:10});
  assert.equal(model.calculateProduct(p,10,'RON',5).cost,650);
});
test('fixed setup is charged once and proportional materials follow the quote quantity',()=>{
  const p=product(),before=JSON.stringify(p),result=model.calculateProduct(p,20);
  assert.equal(result.cost,160);assert.equal(result.unitPrice,10.4);assert.equal(JSON.stringify(p),before);
  p.consumption[0].total_cost=999999;assert.equal(model.calculateProduct(p,20).cost,160,'Cached legacy totals cannot affect the calculation');
});
test('warehouse format prices take precedence over material conversion factors',()=>{
  const material={id:'m',nume:'PVC',pret_unitar:10,moneda:'EUR'};
  assert.deepEqual(plain(model.materialFormatPrice(material,{id:'f',nume:'Placă',factor_conversie:2.5})),{price:25,currency:'EUR'});
  assert.deepEqual(plain(model.materialFormatPrice(material,{id:'f',nume:'Placă',factor_conversie:2.5,pret_unitar:80,moneda:'RON'})),{price:80,currency:'RON'});
});
test('incomplete consumption, invalid quantities and invalid exchange rates are rejected',()=>{
  const p=product();assert.equal(model.productErrors(p).length,0);
  for(const patch of [{name:''},{baseQuantity:0},{exchangeRate:0},{markup:-1},{consumption:[]},{consumption:[{...p.consumption[0],name:''}]},{consumption:[{...p.consumption[0],price:NaN}]}])assert(model.productErrors({...p,...patch}).length);
  assert.throws(()=>model.calculateProduct(p,0));assert.throws(()=>model.convertCurrency(10,'EUR','RON',0));
});
test('multi-product quotes apply line discounts and configurable VAT with monetary rounding',()=>{
  const q=quote();q.lines=[{...q.lines[0],quantity:3,unitPrice:10.05,discount:10},{...q.lines[0],id:'b',quantity:2,unitPrice:20,discount:0}];q.vat=19;
  assert.deepEqual(plain(model.quoteTotals(q)),{lines:[27.14,40],net:67.14,vat:12.76,total:79.9});
  assert.equal(model.quoteErrors(q).length,0);
});
test('invalid dates, missing clients and malformed commercial values cannot be exported',()=>{
  const q=quote();
  for(const patch of [{date:'2026-99-99'},{validUntil:'2026-02-31'},{validUntil:'2026-01-01'},{client:''},{vat:NaN},{lines:[]},{lines:[{...q.lines[0],discount:101}]}])assert(model.quoteErrors({...q,...patch}).length);
});
test('commercial snapshots exclude internal costs and remain independent of later product edits',()=>{
  const q=quote();q.lines[0].cost=123;q.lines[0].consumption=product().consumption;q.markup=30;
  const snapshot=model.commercialQuote(q);q.lines[0].name='Changed';
  assert.equal(snapshot.lines[0].name,'Display șină');assert(!JSON.stringify(snapshot).includes('consumption'));assert(!('cost' in snapshot.lines[0]));assert(!('markup' in snapshot));
});
test('product saves preserve retained files, remove selected files and never overwrite audit metadata',async()=>{
  let body;
  const pb={authStore:{record:{id:'user'}},collection:name=>{assert.equal(name,'produse_standard');return {update:async(id,data)=>{assert.equal(id,'product');body=data;return {id,...Object.fromEntries(data),data:JSON.parse(data.get('data')),images:['keep.jpg']};}};}};
  const store=load('lib/standardProductStore.ts',{'@/lib/pocketbase':pb,'@/lib/standardProducts':model});
  const p={...product(),images:['keep.jpg','remove.jpg'],created_by:'someone'};
  await store.saveStandardProduct(p,p,['keep.jpg'],[new File(['image'],'new.png',{type:'image/png'})]);
  assert.deepEqual(body.getAll('images-'),['remove.jpg']);assert.equal(body.getAll('images+').length,1);assert.equal(body.get('created_by'),null);
  assert(!('created_by' in JSON.parse(body.get('data'))));assert.equal(JSON.parse(body.get('data')).consumption[0].name,'PVC');
});
test('a quote whose save response was lost is recovered using the same ID and canonical snapshot',async()=>{
  const q=quote(),snapshot=model.commercialQuote(q),reverse=Object.fromEntries(Object.entries(plain(snapshot)).reverse());let creates=0;
  const pb={authStore:{record:{id:'user'}},collection:()=>({create:async body=>{creates++;assert.equal(body.get('id'),'abcdefghijklmno');assert.equal(body.get('created_by'),'user');throw Error('Lost reply');},getOne:async()=>({id:'abcdefghijklmno',document:'saved.pdf',content:reverse})})};
  const store=load('lib/standardProductStore.ts',{'@/lib/pocketbase':pb,'@/lib/standardProducts':model});
  const saved=await store.persistStandardQuote(q,new Blob(['%PDF'],{type:'application/pdf'}),'abcdefghijklmno');assert.equal(saved.document,'saved.pdf');assert.equal(creates,1);
});
test('real PDF renderer embeds Romanian fonts, product images and all product pages',async()=>{
  const adapted={...renderer,Font:{register:config=>renderer.Font.register({...config,fonts:config.fonts.map(font=>({...font,src:path.join(root,'public',font.src)}))})}};
  const {default:StandardQuotePDF}=load('components/pdf/StandardQuotePDF.tsx',{'react':React,'react/jsx-runtime':jsxRuntime,'@react-pdf/renderer':adapted,'@/lib/standardProducts':model});
  const q=quote();q.lines[0].images=['data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAEklEQVR4nGPwd3v6Hx9mGBkKAEjnnkErZ7XOAAAAAElFTkSuQmCC'];
  q.lines.push({...q.lines[0],id:'second',name:'Produs ambalat',images:[]});
  const buffer=await renderer.renderToBuffer(React.createElement(StandardQuotePDF,{quote:q}));
  const doc=await PDFDocument.load(buffer);assert.equal(doc.getPageCount(),3);assert.equal(doc.getTitle(),'Ofertă OF-TEST — Client Șerban');assert(buffer.length>10000);
  const out=path.join(root,'../Test_Output/standard-products-preview');fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'oferta-exemplu.pdf'),buffer);
});

test('PDF settings preserve explicit choices, strip unknown fields and keep all eight selected product images',()=>{
  const q=quote();q.pdfSettings={...model.DEFAULT_QUOTE_PDF,showClaim:false,claim:'Oferta personalizată',accentColor:'invalid',showSpecifications:false,extraImages:[{id:'x',src:'javascript:alert(1)',caption:'bad'}],privateCost:999};
  q.lines[0].images=Array.from({length:8},(_,i)=>`https://example.com/${i}.jpg`);
  const snapshot=model.commercialQuote(q);
  assert.equal(snapshot.pdfSettings.showClaim,false);assert.equal(snapshot.pdfSettings.showSpecifications,false);
  assert.equal(snapshot.pdfSettings.claim,'Oferta personalizată');assert.equal(snapshot.pdfSettings.accentColor,'#4f46e5');assert.equal(snapshot.pdfSettings.extraImages.length,0);
  assert(!('privateCost' in snapshot.pdfSettings));assert.equal(snapshot.lines[0].images.length,8);
  snapshot.lines[0].images.pop();assert.equal(q.lines[0].images.length,8);
});
test('PDF hides claims, commercial notes, specifications and monetary fields while rendering custom text and extra image pages',async()=>{
  const adapted={...renderer,Font:{register:config=>renderer.Font.register({...config,fonts:config.fonts.map(font=>({...font,src:path.join(root,'public',font.src)}))})}};
  const {default:PDF}=load('components/pdf/StandardQuotePDF.tsx',{'react':React,'react/jsx-runtime':jsxRuntime,'@react-pdf/renderer':adapted,'@/lib/standardProducts':model});
  const q=quote();q.notes='SECRET_COMMERCIAL_NOTES';q.lines[0].description='SECRET_SPECIFICATIONS';
  const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAEklEQVR4nGPwd3v6Hx9mGBkKAEjnnkErZ7XOAAAAAElFTkSuQmCC';
  q.pdfSettings={...model.DEFAULT_QUOTE_PDF,claim:'Ofertă creată pentru proiectul tău',showCommercialDescription:false,showSpecifications:false,showPrices:false,showProductPrices:false,showTotals:false,showExchangeRate:false,showQuantity:false,footerText:'Contactează echipa noastră',extraImages:[{id:'extra',src:image,caption:'Randare suplimentară'}]};
  const textOf=node=>node==null||typeof node==='boolean'?'':Array.isArray(node)?node.map(textOf).join(' '):typeof node==='object'?textOf(node.props?.children):String(node);
  let tree=PDF({quote:q}),text=textOf(tree);
  assert(text.includes(q.pdfSettings.claim));assert(text.includes('Contactează echipa noastră'));assert(text.includes('Randare suplimentară'));
  for(const hidden of ['O soluție pregătită pentru tine.','SECRET_COMMERCIAL_NOTES','SECRET_SPECIFICATIONS','DESCRIERE ȘI SPECIFICAȚII','Total ofertă','Preț / UM','Valoare netă','TVA 0%'])assert(!text.includes(hidden),hidden);
  let buffer=await renderer.renderToBuffer(tree),doc=await PDFDocument.load(buffer);assert.equal(doc.getPageCount(),3);
  const out=path.join(root,'../Test_Output/standard-products-preview');fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'oferta-personalizata.pdf'),buffer);
  q.pdfSettings.showClaim=false;q.pdfSettings.showProductPages=false;tree=PDF({quote:q});text=textOf(tree);assert(!text.includes(q.pdfSettings.claim));assert(!text.includes('FIȘĂ PRODUS'));
  buffer=await renderer.renderToBuffer(tree);doc=await PDFDocument.load(buffer);assert.equal(doc.getPageCount(),2,'Summary and an independent extra image page remain');
});
test('uploaded PDF pictures do not bloat PB JSON and a lost save reply still recovers the saved PDF',async()=>{
  const q=quote();q.lines[0].images=['data:image/jpeg;base64,abc','https://example.com/photo.jpg'];
  q.pdfSettings={...model.DEFAULT_QUOTE_PDF,claim:'Ofertă personalizată',extraImages:[{id:'extra',src:'data:image/jpeg;base64,abc',caption:'Imagine finală'}]};
  let savedSnapshot;
  const pb={authStore:{record:{id:'user'}},collection:()=>({create:async body=>{savedSnapshot=JSON.parse(body.get('content'));throw Error('Lost reply');},getOne:async()=>({id:'abcdefghijklmno',document:'saved.pdf',content:savedSnapshot})})};
  const store=load('lib/standardProductStore.ts',{'@/lib/pocketbase':pb,'@/lib/standardProducts':model});
  const saved=await store.persistStandardQuote(q,new Blob(['%PDF'],{type:'application/pdf'}),'abcdefghijklmno');
  assert.equal(saved.document,'saved.pdf');assert(!JSON.stringify(savedSnapshot).includes('base64'));assert.equal(savedSnapshot.pdfSettings.claim,'Ofertă personalizată');assert.equal(q.pdfSettings.extraImages.length,1);
});
