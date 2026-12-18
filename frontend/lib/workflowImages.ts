import { withRequestTimeout } from '@/lib/requestTimeout';
import pb from '@/lib/pocketbase';

/** Clipboard screenshots stay readable, with a bounded upload size. */
export async function prepareWorkflowImage(file: Blob): Promise<{ file: Blob; width: number; height: number }> {
  if (file.size > 20 * 1024 * 1024) throw new Error('Imaginea din clipboard este prea mare (maximum 20 MB).');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image(); image.src = url; await image.decode();
    const factor = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(image.naturalWidth * factor)); canvas.height = Math.max(1, Math.round(image.naturalHeight * factor));
    const context = canvas.getContext('2d'); if (!context) throw new Error('Imaginea nu poate fi procesată în acest browser.');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const encode = (type: string, quality?: number) => new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Conversia imaginii a eșuat.')), type, quality));
    let result = await encode('image/png');
    if (result.size > 1024 * 1024) { context.globalCompositeOperation = 'destination-over'; context.fillStyle = '#fff'; context.fillRect(0, 0, canvas.width, canvas.height); result = await encode('image/jpeg', 0.82); }
    if (result.size > 1024 * 1024) throw new Error('Imaginea rămâne prea mare după optimizare. Copiază o captură mai mică.');
    return { file: result, width: canvas.width, height: canvas.height };
  } finally { URL.revokeObjectURL(url); }
}

export async function uploadWorkflowImage(target: string, file: Blob) {
  return withRequestTimeout(30000, undefined, async requestSignal => {
    const body = new FormData(); body.set('target', target); body.set('image', file, file.type === 'image/jpeg' ? 'captura.jpg' : 'captura.png');
    const response = await fetch('/api/workflow-images', { method: 'POST', headers: { Authorization: `Bearer ${pb.authStore.token}` }, body, signal: requestSignal });
    const result = await response.json(); if (!response.ok) throw new Error(result.error || 'Încărcarea imaginii a eșuat.');
    return result as { id: string; data: string };
  });
}
