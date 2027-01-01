import pb from './pocketbase';
import { REPORT_MAX_PHOTO_BYTES } from './operatorReports';

export async function reportsRequest<T>(path = '', body?: unknown, signal?: AbortSignal): Promise<T> {
  const identity = pb.authStore.record?.id, token = pb.authStore.token;
  if (!identity || !token) throw new Error('Autentifică-te pentru a continua.');
  const multipart = body instanceof FormData;
  const response = await fetch('/api/operator-reports' + path,{method:body === undefined ? 'GET' : 'POST',headers:{Authorization:`Bearer ${token}`,...(body === undefined || multipart ? {} : {'Content-Type':'application/json'})},body:body === undefined ? undefined : multipart ? body : JSON.stringify(body),cache:'no-store',signal:signal ? AbortSignal.any([signal,AbortSignal.timeout(30000)]) : AbortSignal.timeout(30000)});
  if (pb.authStore.record?.id !== identity) throw new Error('Sesiunea s-a schimbat. Reîncarcă pagina.');
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Operațiunea nu a reușit. Reîncearcă.');
  return data;
}

/** Bound the entire mobile upload below the platform's request limit. */
export async function reportPhoto(file: File, peste?: (context: CanvasRenderingContext2D, latime: number, inaltime: number) => void): Promise<File> {
  if (!file.type.startsWith('image/') || file.size > 30000000) throw new Error('Alege o fotografie de maximum 30 MB.');
  const source = URL.createObjectURL(file);
  try {
    const image = new Image(); image.src=source; await image.decode();
    const canvas = document.createElement('canvas'), scale=Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight));
    canvas.width=Math.max(1,Math.round(image.naturalWidth*scale)); canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
    const context=canvas.getContext('2d'); if (!context) throw new Error('Fotografia nu poate fi pregătită.');
    context.fillStyle='#fff'; context.fillRect(0,0,canvas.width,canvas.height); context.drawImage(image,0,0,canvas.width,canvas.height); peste?.(context,canvas.width,canvas.height);
    for (const quality of [0.85,0.7,0.5,0.35]) {
      const blob=await new Promise<Blob | null>(resolve => canvas.toBlob(resolve,'image/jpeg',quality));
      if (blob && blob.size <= REPORT_MAX_PHOTO_BYTES) return new File([blob],'fotografie.jpg',{type:'image/jpeg'});
    }
    throw new Error('Fotografia este prea mare. Alege o versiune mai mică.');
  } finally { URL.revokeObjectURL(source); }
}
