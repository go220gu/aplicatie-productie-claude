/** Cancellation and deadlines without AbortSignal.any/timeout (older browsers). */
export async function withRequestTimeout<T>(milliseconds: number, source: AbortSignal | undefined, operation: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  let timedOut = false;
  if (source?.aborted) controller.abort(); else source?.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, milliseconds);
  try {
    if (controller.signal.aborted) { const error = new Error('Cererea a fost anulată.'); error.name = 'AbortError'; throw error; }
    return await operation(controller.signal);
  } catch (error) {
    if (timedOut && !source?.aborted) { const timeout = new Error(`Serverul nu a răspuns în ${Math.round(milliseconds / 1000)} secunde. Reîncearcă.`); timeout.name = 'TimeoutError'; throw timeout; }
    throw error;
  } finally { clearTimeout(timer); source?.removeEventListener('abort', cancel); }
}
