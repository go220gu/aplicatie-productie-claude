import { QUICK_FILE_BYTES, QUICK_FILE_TYPES } from './quickQuotes';

export function appendQuoteAttachments(current: File[], incoming: File[]): File[] {
  const next = [...current, ...incoming];
  if (next.length > 4 || next.reduce((bytes, file) => bytes + file.size, 0) > QUICK_FILE_BYTES
    || next.some(file => !file.size || !QUICK_FILE_TYPES[file.name.split('.').pop()?.toLowerCase() || ''])) {
    throw new Error('Maximum 4 fișiere, 2 MB în total: PDF, PNG, JPEG, WebP, DOCX, TXT sau CSV.');
  }
  return next;
}

/** Prefer clipboard items; browsers often expose the same image again in files. */
export function quoteClipboardImages(clipboard: Pick<DataTransfer, 'items' | 'files'>): File[] {
  const items = Array.from(clipboard.items || []).filter(item => item.kind === 'file' && item.type.startsWith('image/'));
  const files = items.length ? items.map(item => item.getAsFile()).filter((file): file is File => !!file) : Array.from(clipboard.files || []).filter(file => file.type.startsWith('image/'));
  const extensions: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
  return files.map((file, index) => new File([file], `imagine-${Date.now()}-${index + 1}.${extensions[file.type] || 'image'}`, { type: file.type }));
}
