export type ClearPage = { ids: string[]; skipped: number; nextCursor?: string; cutoff?: string };

/** Idempotent pages: keep the original cutoff/cursor when a response is lost.
 * Temporary failures retry with backoff; validation and access errors stop. */
export async function clearNotificationPages(options: {
  ids?: string[]; orderId?: string;
  request: (body: Record<string, unknown>) => Promise<ClearPage>;
  onPage: (page: ClearPage) => void;
  onRetry: (attempt: number) => void;
  isCurrent: () => boolean;
  sleep?: (ms: number) => Promise<void>;
  cutoff?: string;
}) {
  const sleep = options.sleep || (ms => new Promise(resolve => setTimeout(resolve, ms)));
  let cutoff = options.cutoff;
  const check = () => { if (!options.isCurrent()) throw Object.assign(Error('Curățarea a fost oprită deoarece contul s-a schimbat.'), { retryable: false }); };
  const request = async (body: Record<string, unknown>) => {
    for (let attempt = 0; ; attempt++) {
      check();
      try { const page = await options.request(body); check(); return page; }
      catch (error) {
        const failure = error as { status?: number; retryable?: boolean };
        const temporary = failure.retryable ?? (!failure.status || [408,429,502,503,504].includes(failure.status));
        if (!temporary || attempt >= 3 || !options.isCurrent()) throw error;
        options.onRetry(attempt + 1);
        await sleep(1000 * 2 ** attempt);
      }
    }
  };
  if (options.ids && !options.orderId) {
    for (let index = 0; index < options.ids.length; index += 10) {
      const page = await request({ ids: options.ids.slice(index, index + 10) });
      options.onPage(page);
      if (index + 10 < options.ids.length) await sleep(250);
    }
  } else {
    if (!cutoff) {
      cutoff = (await request({ prepare: true })).cutoff;
      if (!cutoff || !Number.isFinite(Date.parse(cutoff))) throw Error('Nu a putut fi stabilită limita de timp pentru curățare. Reîncearcă.');
    }
    let cursor = '';
    do {
      const page = await request({ all: true, cursor, cutoff, orderId: options.orderId });
      options.onPage(page);
      if (page.nextCursor && page.nextCursor === cursor) throw Error('Curățarea nu a avansat. Reîncearcă.');
      cursor = page.nextCursor || '';
      if (cursor) await sleep(250);
    } while (cursor);
  }
}
