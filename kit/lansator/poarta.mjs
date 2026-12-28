// Poarta unică a aplicației: calculatoarele din firmă folosesc o singură adresă și un singur port.
//   /pb/*     -> baza de date (inclusiv actualizările în timp real)
//   /__kit/*  -> administrarea instalării
//   restul    -> aplicația
import http from 'node:http';

const LOCAL = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
/** Numai browserul deschis chiar pe server. Un proxy sau un tunel de pe același calculator aduce cereri din afară. */
export const esteLocal = cerere => LOCAL.has(cerere.socket.remoteAddress) && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(cerere.headers.host || '') && !['x-forwarded-for', 'x-forwarded-host', 'forwarded', 'cf-connecting-ip', 'cf-ray', 'x-real-ip', 'via'].some(h => h in cerere.headers);
const HOP = ['connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'te', 'trailer', 'transfer-encoding', 'upgrade'];
const pagina = (titlu, text) => `<!doctype html><html lang="ro"><meta charset="utf-8"><meta http-equiv="refresh" content="3"><meta name="viewport" content="width=device-width"><title>${titlu}</title><style>body{font:16px system-ui,sans-serif;background:#f5f7fb;color:#172b45;display:grid;place-items:center;height:100vh;margin:0}div{background:#fff;padding:40px 48px;border-radius:14px;box-shadow:0 8px 30px #172b4514;max-width:420px}h1{font-size:20px;margin:0 0 8px}p{margin:0;color:#64748b;line-height:1.5}</style><div><h1>${titlu}</h1><p>${text}</p></div></html>`;

export function creeazaPoarta({ jurnal, adresaRetea, adresaPublica, porturi, administrare, sigur = false, exterior = false, inainte, limitaIncercari = 10 }) {
  const agent = new http.Agent({ keepAlive: true, maxSockets: 256 });
  const esecuri = new Map();
  const blocat = ip => { const e = esecuri.get(ip); if (!e) return false; if (Date.now() - e.de > 5 * 60e3) { esecuri.delete(ip); return false; } return e.n >= limitaIncercari; };
  const esec = ip => { const e = esecuri.get(ip); if (!e || Date.now() - e.de > 5 * 60e3) esecuri.set(ip, { n: 1, de: Date.now() }); else e.n++; if (esecuri.size > 5000) esecuri.clear(); };
  const raspuns = (res, cod, corp, antete = {}) => { if (res.headersSent) return res.destroy(); res.writeHead(cod, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...antete }); res.end(typeof corp === 'string' ? corp : JSON.stringify(corp)); };

  return function trateaza(req, res) {
    if (inainte?.(req, res, sigur)) return;
    const ip = (exterior && /^[\da-f.:]{3,45}$/i.test(req.headers['cf-connecting-ip'] || '') ? req.headers['cf-connecting-ip'] : req.socket.remoteAddress) || '', gazda = req.headers.host || '', local = !exterior && esteLocal(req);
    const proto = sigur ? 'https' : 'http';
    res.on('error', () => {});
    const origine = req.headers.origin;
    if (origine) {
      let h = ''; try { h = new URL(origine).host; } catch { /* origine invalidă */ }
      if (h !== gazda && !['GET', 'HEAD'].includes(req.method)) return raspuns(res, 403, { error: 'Cererea vine de pe alt site și a fost refuzată.' });
    }
    if (!/^\/(?!\/)/.test(req.url)) return raspuns(res, 400, { error: 'Adresă invalidă.' });
    const cale = req.url.split('?')[0];
    if (cale.startsWith('/__kit/')) return void Promise.resolve(administrare(req, res, { local, raspuns })).catch(e => { if (!e.cod) jurnal?.(`${req.method} ${cale}: ${e.stack || e}`); raspuns(res, e.cod || 500, { error: e.cod ? e.message : 'Operația nu a reușit. Vezi jurnalul serverului.' }); });

    const baza = cale === '/pb' || cale.startsWith('/pb/');
    const port = baza ? porturi().baza : porturi().aplicatie;
    if (!port) return raspuns(res, 503, pagina('Aplicația pornește', 'Pagina se reîncarcă singură în câteva secunde.'), { 'content-type': 'text/html; charset=utf-8', 'retry-after': '3' });
    let tinta = req.url;
    if (baza) {
      tinta = req.url.slice(3) || '/';
      const decodat = (() => { try { return decodeURIComponent(tinta.split('?')[0]); } catch { return ''; } })();
      // Panoul tehnic al bazei și conturile lui se folosesc numai de pe calculatorul-server.
      if (!local && (!decodat || /^\/+_(\/|$)/.test(decodat) || /\/collections\/(_superusers|pbc_3142635823)(\/|$)/i.test(decodat))) return raspuns(res, 403, { error: 'Disponibil numai de pe calculatorul pe care este instalată aplicația.' });
    }
    const autentificare = baza && req.method === 'POST' && /\/auth-with-password$/.test(cale);
    if (autentificare && blocat(ip)) return raspuns(res, 429, { status: 429, message: 'Prea multe încercări de autentificare. Încearcă din nou peste 5 minute.', data: {} });

    const antete = { ...req.headers };
    for (const h of HOP) delete antete[h];
    for (const h of Object.keys(antete)) if (h.startsWith('x-kit-') || h.startsWith('x-forwarded-') || h === 'x-middleware-subrequest') delete antete[h];
    Object.assign(antete, { 'x-forwarded-for': ip.replace(/^::ffff:/, ''), 'x-real-ip': ip.replace(/^::ffff:/, ''), 'x-kit-local': local ? '1' : '0', 'x-kit-adresa': `${proto}://${gazda}`, 'x-kit-retea': adresaRetea?.() || '', 'x-kit-publica': adresaPublica?.() || '' });
    // Next.js folosește „localhost” în adresa cererii; originea trebuie să fie aceeași.
    const intern = `localhost:${port}`;
    antete.host = intern;
    if (origine) antete.origin = `http://${intern}`;
    const spre = http.request({ host: '127.0.0.1', port, method: req.method, path: tinta, headers: antete, agent }, r => {
      const iesire = { ...r.headers };
      for (const h of HOP) delete iesire[h];
      if (iesire.location) iesire.location = iesire.location.replace(new RegExp(`^https?://(127\\.0\\.0\\.1|localhost):${port}`), '') || '/';
      // Browserul nu păstrează paginile: după instalare sau actualizare ar deschide una veche, care cere fișiere dispărute.
      if (!baza && String(iesire['content-type']).startsWith('text/html')) iesire['cache-control'] = 'no-cache, must-revalidate';
      iesire['x-content-type-options'] = 'nosniff'; iesire['referrer-policy'] = 'same-origin'; iesire['x-frame-options'] ??= 'SAMEORIGIN';
      if (autentificare) { if (r.statusCode === 428) { /* parola este bună, urmează codul */ } else if (r.statusCode >= 400) esec(ip); else esecuri.delete(ip); }
      res.writeHead(r.statusCode, iesire);
      r.pipe(res);
      r.on('error', () => res.destroy());
    });
    spre.on('error', () => { if (!res.headersSent) raspuns(res, 502, cale.startsWith('/api') || baza ? { error: 'Serverul repornește. Încearcă din nou în câteva secunde.', message: 'Serverul repornește.' } : pagina('Aplicația repornește', 'Pagina se reîncarcă singură în câteva secunde.'), cale.startsWith('/api') || baza ? {} : { 'content-type': 'text/html; charset=utf-8' }); else res.destroy(); });
    res.on('close', () => { if (!res.writableFinished) spre.destroy(); });
    req.on('error', () => spre.destroy());
    req.pipe(spre);
  };
}
