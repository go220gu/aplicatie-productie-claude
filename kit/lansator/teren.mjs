// Dosarele montajelor, releveelor și campaniilor. Aplicația spune ce fișiere are fiecare și le scrie; aici ajung în stocarea firmei.
import fs from 'node:fs';
import path from 'node:path';
import { ScrieZip } from './zip.mjs';
import { numeSigur } from './stocare.mjs';

const eroare = (mesaj, cod = 400) => Object.assign(Error(mesaj), { cod }), RADACINI = { montaj: 'Montaje', releveu: 'Relevee', campanie: 'Campanii' }, doua = n => String(n).padStart(2, '0');
export const felTeren = id => /^mtj[a-z0-9]{12}$/.test(id || '') ? 'montaj' : /^rv2[a-f0-9]{12}$/.test(id || '') ? 'releveu' : '';
export function caleTeren(fel, c) {
  const d = new Date(String(c.creat || '').replace(' ', 'T')), z = Number.isNaN(d.getTime()) ? new Date() : d; return `${RADACINI[fel]}/${numeSigur([`${z.getFullYear()}-${doua(z.getMonth() + 1)}-${doua(z.getDate())}`, numeSigur(c.client, 40), numeSigur(c.titlu, 60) && `- ${numeSigur(c.titlu, 60)}`].filter(Boolean).join(' '), 120)}`;
}
/** Fișierele scrise de aplicație se reînnoiesc cel mult o dată la două minute: pe teren se bifează des. */
const RAR = 2 * 60e3, PE_TURA = 60;
export class Teren {
  constructor(stocare) { this.stocare = stocare; this.vazute = new Map(); this.scrise = new Map(); this.arhive = new Map(); this.urmator = 0; this.coada = new Map(); for (const k of stocare.config.teren?.reluat || []) this.coada.set(k, 0); }
  get server() { return this.stocare.server; }
  async api(cale, o = {}) {
    const r = await fetch(`http://127.0.0.1:${this.server.porturi.aplicatie}/api/dosare/${cale}`, { ...o, headers: { authorization: `Bearer ${this.server.config.secretProgramator}`, ...(o.body ? { 'content-type': 'application/json' } : {}) }, signal: AbortSignal.timeout(180e3) });
    if (!r.ok) throw eroare((await r.json().catch(() => null))?.error || 'Aplicația nu a pregătit dosarul.', r.status); return r;
  }
  colectie(fel) { return fel === 'campanie' ? ['dosare_campanii', 'campanie'] : ['dosare_comenzi', 'comanda']; }
  async dosarul(fel, id) { const [c, k] = this.colectie(fel); return (await this.server.cere('GET', `/api/collections/${c}/records?perPage=1&filter=${encodeURIComponent(`${k}='${id}'`)}`)).items[0] || null; }
  /** Două lucrări cu același client, nume și zi primesc dosare diferite. */
  async creeaza(fel, id, continut) {
    const cheie = `${fel}:${id}`; return (this.creari ??= new Map()).get(cheie) || (() => { const p = this.#creeaza(fel, id, continut).finally(() => this.creari.delete(cheie)); this.creari.set(cheie, p); return p; })();
  }
  async #creeaza(fel, id, continut) {
    const s = this.stocare, l = s.locComenzi, ex = await this.dosarul(fel, id); if (ex) return ex; if (!l) throw eroare('Nu este ales un loc pentru dosarele comenzilor.'); const c = continut || await (await this.api(`${fel}/${id}`)).json(), [col, k] = this.colectie(fel), baza = caleTeren(fel, c); let cale = baza;
    for (let i = 2; (await this.server.cere('GET', `/api/collections/${col}/records?perPage=1&filter=${encodeURIComponent(`loc='${l.id}'&&cale='${cale.replaceAll("'", "\\'")}'`)}`)).items.length; i++) cale = `${baza} (${i})`;
    for (const d of ['', ...c.dosare]) await s.rclone(['mkdir', s.tinta(l, cale, d)]); s.oglindaDupa = 0;
    return this.server.cere('POST', `/api/collections/${col}/records`, { [k]: id, loc: l.id, cale, copiate: { dosare: c.dosare.map(nume => ({ nume })), f: {} } });
  }
  /** Copiază ce lipsește. Un fișier deja copiat nu mai revine dacă omul l-a șters sau l-a mutat. */
  async sincronizeaza(fel, id) {
    const s = this.stocare, c = await (await this.api(`${fel}/${id}`)).json(), d = await this.creeaza(fel, id, c), l = s.config.locuri.find(x => x.id === d.loc); if (!l) return { ramase: false };
    const copiate = { dosare: c.dosare.map(nume => ({ nume })), f: { ...d.copiate?.f } }, [col] = this.colectie(fel); let n = 0, ramase = false, gresit = null, peste = 0;
    const salveaza = () => this.server.cere('PATCH', `/api/collections/${col}/records/${d.id}`, { copiate });
    for (const f of c.fisiere) {
      if (copiate.f[f.cheie] === f.semn) continue; if (s.oprit) break; const k = `${fel}:${id}:${f.cheie}`; if (f.automat && copiate.f[f.cheie] && Date.now() - (this.scrise.get(k) || 0) < RAR) { ramase = true; peste = Math.max(peste, (this.scrise.get(k) || 0) + RAR); continue; } if (n >= PE_TURA) { ramase = true; peste = 0; break; }
      const t = path.join(this.server.date, 'temporar', `dosar-${process.pid}-${Date.now()}-${n}`);
      try { fs.mkdirSync(path.dirname(t), { recursive: true }); fs.writeFileSync(t, Buffer.from(await (await this.api(`${fel}/${id}/fisier/${f.cheie}`)).arrayBuffer()), { mode: 0o600 }); await s.rclone(['copyto', t, s.tinta(l, d.cale, f.cale)], { timp: 10 * 60e3 }); copiate.f[f.cheie] = f.semn; if (f.automat) this.scrise.set(k, Date.now()); if (++n % 20 === 0) await salveaza(); }
      catch (e) { if (e.cod === 404) { copiate.f[f.cheie] = f.semn; n++; } else gresit = e; } finally { fs.rmSync(t, { force: true }); }
    }
    if (n) { await salveaza(); s.oglindaDupa = 0; s.stari[l.id] = { ...s.stari[l.id], la: new Date().toISOString(), eroare: '' }; } if (gresit) throw gresit; return { ramase, peste };
  }
  cere(fel, id) { this.coada.set(`${fel}:${id}`, 0); this.urmator = 0; if (!this.lucru) setTimeout(() => void this.bate(), 50).unref?.(); else this.incaOData = true; }
  /** O trecere: ce s-a schimbat în aplicație intră la rând, apoi fiecare dosar se completează. */
  async bate({ toate = false } = {}) {
    const s = this.stocare; if (toate) { this.toate = true; this.urmator = 0; } if (this.lucru || s.oprit || !s.locComenzi || !this.server.porturi.aplicatie || Date.now() < this.urmator) return; this.lucru = true; this.incaOData = false;
    try {
      const inceput = this.coada.size, t = s.config.teren || {}, tot = this.toate, dupa = tot ? '' : t.dupa || (s.config.deCand || new Date().toISOString()).replace('T', ' '); this.toate = false;
      // Un minut înapoi: o salvare lungă poate apărea după una mai nouă. Ce a fost deja văzut se sare.
      const inapoi = dupa ? new Date(Date.parse(dupa.replace(' ', 'T')) - 60e3).toISOString().replace('T', ' ') : '', { randuri } = await (await this.api(`modificate?dupa=${encodeURIComponent(inapoi)}`)).json(); let ultim = dupa;
      for (const r of randuri) { const k = `${r.fel}:${r.id}`; if (r.la > ultim) ultim = r.la; if (!tot && this.vazute.get(k) === r.la) continue; this.vazute.set(k, r.la); if (tot || s.config.automat || await this.dosarul(r.fel, r.id)) this.coada.set(k, 0); }
      if (this.vazute.size > 5000) this.vazute.clear(); if (ultim !== t.dupa || this.coada.size !== inceput) this.tine(ultim);
      for (const [k, cand] of [...this.coada]) {
        if (s.oprit || this.server.ocupat) break; if (cand > Date.now()) continue; const [fel, id] = k.split(':'); this.coada.delete(k);
        try { const r = await this.sincronizeaza(fel, id); if (r.ramase) this.coada.set(k, r.peste || 0); }
        catch (e) { if (e.cod === 404) continue; this.coada.set(k, Date.now() + 2 * 60e3); this.server.jurnal(`[dosare] ${k}: ${e.message}`); const l = s.locComenzi; if (l && e.cod === 502) { s.stari[l.id] = { ...s.stari[l.id], la: new Date().toISOString(), eroare: e.message }; for (const x of this.coada.keys()) this.coada.set(x, Date.now() + 2 * 60e3); break; } }
      }
      this.tine(ultim);
    } catch (e) { this.urmator = Date.now() + 60e3; this.server.jurnal(`[dosare] ${e.message}`); } finally { this.lucru = false; if (this.incaOData) setTimeout(() => void this.bate(), 50).unref?.(); }
  }
  /** Rândul rămas se păstrează și peste o repornire. */
  tine(dupa) { const nou = { dupa, reluat: [...this.coada.keys()].slice(0, 5000) }; if (JSON.stringify(nou) === JSON.stringify(this.stocare.config.teren)) return; this.stocare.config.teren = nou; this.stocare.salveaza(); }

  // ---- Arhiva pentru client ----
  async arhiveaza(id, o, cine) {
    if (!this.stocare.locComenzi) throw eroare('Alege întâi locul dosarelor în Administrare → Stocare.', 409); if (this.arhive.get(id)?.fel === 'lucru') throw eroare('Arhiva se pregătește deja.', 409); const stare = { fel: 'lucru', facute: 0, total: 0, eroare: '' }; this.arhive.set(id, stare);
    void this.#arhiva(id, o, cine, stare).catch(e => { Object.assign(stare, { fel: 'eroare', eroare: e.cod ? e.message : 'Arhiva nu a putut fi făcută. Detaliile sunt în jurnalul tehnic.' }); this.server.jurnal(`[arhiva] ${id}: ${e.message}`); });
  }
  async #arhiva(id, o, cine, stare) {
    const s = this.stocare, q = `probleme=${o.probleme ? 1 : 0}&observatii=${o.observatii ? 1 : 0}`, d = await this.creeaza('campanie', id), a = await (await this.api(`campanie/${id}/arhiva?${q}`)).json(), t = path.join(this.server.date, 'temporar', `arhiva-${id}-${Date.now()}.zip`), lipsa = []; stare.total = a.fisiere.length; fs.mkdirSync(path.dirname(t), { recursive: true }); const z = new ScrieZip(t);
    try {
      for (const f of a.fisiere) { if (s.oprit) throw eroare('Serverul s-a oprit înainte ca arhiva să fie gata.', 503); try { z.adauga(f.cale, Buffer.from(await (await this.api(`campanie/${id}/fisier/${f.cheie}`)).arrayBuffer())); } catch (e) { if (e.cod !== 404) throw e; lipsa.push(f.cheie); } stare.facute++; }
      z.adauga(a.excel, Buffer.from(await (await this.api(`campanie/${id}/arhiva?${q}`, { method: 'POST', body: JSON.stringify({ lipsa }) })).arrayBuffer())); z.gata(); const marime = fs.statSync(t).size, c = new Date(), zi = `${c.getFullYear()}-${doua(c.getMonth() + 1)}-${doua(c.getDate())}`, loc = '4 Arhiva client'; await s.rclone(['mkdir', s.tinta(s.loc(d.loc), d.cale, loc)]); const nume = await s.primeste(d, loc, `${a.nume} ${zi}.zip`, true, t);
      await this.server.cere('PATCH', `/api/collections/campanii/records/${id}`, { arhiva: { nume, cale: `${loc}/${nume}`, la: c.toISOString(), de: cine, marime, poze: a.fisiere.length - lipsa.length, lipsa: lipsa.length } }); stare.fel = 'gata';
    } finally { z.inchide(); fs.rmSync(t, { force: true }); }
  }
  inchide() { this.coada.size && this.tine(this.stocare.config.teren?.dupa || ''); }
}
