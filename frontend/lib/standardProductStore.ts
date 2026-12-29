import pb from '@/lib/pocketbase';
import type { RecordModel } from 'pocketbase';
import { PRODUCT_COLLECTION, QUOTE_COLLECTION, commercialQuote, restoreQuotePdfSettings, newProduct, productErrors, quoteErrors, type ProductData, type StandardProduct, type StandardQuote } from '@/lib/standardProducts';

export const TIPURI_POZA=['image/jpeg','image/png','image/webp'],LIMITA_POZE=8;
export function asStandardProduct(record:RecordModel):StandardProduct {
  return {...newProduct(),...record.data,id:record.id,name:record.name,code:record.code||'',category:record.category||'',archived:!!record.archived,images:record.images||[],collectionId:record.collectionId,collectionName:record.collectionName};
}
export const productImageUrl=(product:StandardProduct,name:string)=>pb.files.getURL(product,name);
export async function saveStandardProduct(data:ProductData,previous:StandardProduct|null,keep:string[],files:File[]) {
  const errors=productErrors(data);if(errors.length)throw new Error(errors.join(' '));
  if(keep.length+files.length>8||files.some(file=>file.size>8*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type)))throw new Error('Imagini invalide: maximum 8 fișiere JPG, PNG sau WebP, de cel mult 8 MB.');
  const body=new FormData();
  // Do not store incidental record metadata alongside the product recipe.
  const payload:ProductData={name:data.name.trim(),code:data.code.trim(),category:data.category.trim(),description:data.description,unit:data.unit.trim(),baseQuantity:data.baseQuantity,exchangeRate:data.exchangeRate,markup:data.markup,currency:data.currency,consumption:data.consumption};
  body.set('name',payload.name);body.set('code',payload.code);body.set('category',payload.category);body.set('data',JSON.stringify(payload));
  if(!previous)body.set('created_by',pb.authStore.record?.id||'');
  for(const name of previous?.images||[])if(!keep.includes(name))body.append('images-',name);
  for(const file of files)body.append(previous?'images+':'images',file);
  const record=previous?await pb.collection(PRODUCT_COLLECTION).update(previous.id,body):await pb.collection(PRODUCT_COLLECTION).create(body);
  return asStandardProduct(record);
}
/** Embed rasterized images so saved PDFs have no dependency on future product edits. */
async function embeddedImage(url:string):Promise<string> {
  const response=await fetch(url);if(!response.ok)throw new Error('O imagine nu a putut fi încărcată pentru PDF.');
  const blob=await response.blob(),bitmap=await createImageBitmap(blob);
  try {
    const scale=Math.min(1,1400/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    const context=canvas.getContext('2d');if(!context)throw new Error('Browserul nu poate pregăti imaginile PDF.');
    context.fillStyle='#ffffff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(bitmap,0,0,canvas.width,canvas.height);
    return canvas.toDataURL('image/jpeg',0.88);
  } finally {bitmap.close();}
}
export async function generateStandardQuote(quote:StandardQuote):Promise<Blob> {
  const errors=quoteErrors(quote);if(errors.length)throw new Error(errors.join(' '));
  const printable=commercialQuote(quote),cache=new Map<string,Promise<string>>();
  const embed=(url:string)=>{let value=cache.get(url);if(!value){value=embeddedImage(url);cache.set(url,value);}return value;};
  const settings=restoreQuotePdfSettings(printable.pdfSettings);
  for(const line of printable.lines)line.images=settings.showProductPages&&settings.showProductImages?await Promise.all(line.images.map(embed)):[];
  if(printable.logo)printable.logo=settings.showLogo?await embed(printable.logo):'';
  if(printable.pdfSettings)printable.pdfSettings.extraImages=await Promise.all(settings.extraImages.map(async image=>({...image,src:await embed(image.src)})));
  const [{pdf},{default:StandardQuotePDF}]=await Promise.all([import('@react-pdf/renderer'),import('@/components/pdf/StandardQuotePDF')]);
  const blob=await pdf(StandardQuotePDF({quote:printable})).toBlob();
  if(blob.size>20*1024*1024)throw new Error('PDF-ul depășește 20 MB. Redu numărul de produse sau imaginile din ofertă.');
  return blob;
}
export async function persistStandardQuote(quote:StandardQuote,pdf:Blob,id:string) {
  const snapshot=commercialQuote(quote),body=new FormData();
  // Uploaded pictures are embedded in the saved PDF, not duplicated into PB JSON.
  const durable=(url:string)=>!url.startsWith('data:')&&!url.startsWith('blob:');
  snapshot.lines=snapshot.lines.map(line=>({...line,images:line.images.filter(durable)}));
  if(snapshot.pdfSettings)snapshot.pdfSettings.extraImages=snapshot.pdfSettings.extraImages.filter(image=>durable(image.src));
  body.set('id',id);body.set('reference',quote.reference.trim());body.set('client',quote.client.trim());body.set('content',JSON.stringify(snapshot));
  body.set('created_by',pb.authStore.record?.id||'');
  body.set('document',new File([pdf],`${quote.reference.replace(/[^a-z0-9_-]/gi,'_')}.pdf`,{type:'application/pdf'}));
  try {return await pb.collection(QUOTE_COLLECTION).create(body);}
  catch(error){
    // Recover a successful save whose network response was lost, without a duplicate quote.
    try{const saved=await pb.collection(QUOTE_COLLECTION).getOne(id);if(saved.document&&JSON.stringify(commercialQuote(saved.content))===JSON.stringify(snapshot))return saved;}catch{}
    throw error;
  }
}
export function downloadQuoteBlob(blob:Blob,reference:string) {
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`Oferta-${reference.replace(/[^a-z0-9_-]/gi,'_')}.pdf`;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
export async function downloadSavedQuote(record:RecordModel) {
  const token=await pb.files.getToken();
  const response=await fetch(pb.files.getURL(record,record.document,{token}));
  if(!response.ok)throw new Error('PDF-ul salvat nu a putut fi descărcat.');
  downloadQuoteBlob(await response.blob(),record.reference);
}
