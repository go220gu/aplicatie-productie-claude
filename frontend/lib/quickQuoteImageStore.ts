/** Binary images live in IndexedDB; localStorage drafts contain only small metadata. */
function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('vertex-quote-images', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('images');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('Browserul nu poate accesa imaginile salvate.'));
    request.onblocked = () => reject(new Error('Închide celelalte file ale aplicației pentru a activa salvarea imaginilor.'));
  });
}
export async function putQuoteImage(userId: string, id: string, blob: Blob): Promise<void> {
  const db = await database();
  try { await new Promise<void>((resolve, reject) => { const transaction = db.transaction('images', 'readwrite'); transaction.objectStore('images').put(blob, `${userId}:${id}`); transaction.oncomplete = () => resolve(); transaction.onabort = transaction.onerror = () => reject(new Error('Imaginea nu a putut fi păstrată în browser. Descarc-o înainte de închiderea paginii.')); }); }
  finally { db.close(); }
}
export async function getQuoteImage(userId: string, id: string): Promise<Blob | null> {
  const db = await database();
  try { return await new Promise((resolve, reject) => { const request = db.transaction('images').objectStore('images').get(`${userId}:${id}`); request.onsuccess = () => resolve(request.result instanceof Blob ? request.result : null); request.onerror = () => reject(new Error('Imaginea salvată nu poate fi citită.')); }); }
  finally { db.close(); }
}
export function blobDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error('Imaginea nu poate fi citită.')); reader.readAsDataURL(blob); });
}
export async function imageReference(blob: Blob): Promise<{ name: string; data: string }> {
  const bitmap = await createImageBitmap(blob);
  try {
    const scale = Math.min(1, 1536 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d'); if (!context) throw new Error('Imaginea nu poate fi pregătită.');
    context.fillStyle = '#ffffff'; context.fillRect(0, 0, canvas.width, canvas.height); context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return { name: 'referinta.jpg', data: canvas.toDataURL('image/jpeg', 0.85).split(',')[1] };
  } finally { bitmap.close(); }
}
