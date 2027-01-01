import type { Optiuni, Oprire, PlanEchipa, Rezumat, Traseu, ZiTraseu } from './tipuri';

/** Ce știe motorul despre o locație. Distanțele vin gata calculate. */
export type Loc = { id: string; de_la?: string; pana_la?: string; durata?: number };
export type Drum = { metri: number; secunde: number };
/** `''` este baza echipei. */
export type Distanta = (de: string, la: string) => Drum;
export type Specificatie = { opriri: string[]; zi_noua?: string[]; /** Ziua plecării, aleasă de om. */ fixata?: string; /** Mențiune pentru echipă. */ nota?: string };
export type Intrari = { locuri: Loc[]; d: Distanta; o: Optiuni; oameni: number; externa: boolean };
type Cursor = { zi: number; t: number; folosit: number };

const ZI = 1440, MARJA = 180, ODIHNA = 600;
export const minute = (h: string) => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
export const ora = (m: number) => { const x = ((Math.round(m) % ZI) + ZI) % ZI; return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };
const serial = (data: string) => Math.round(Date.parse(`${data}T00:00:00Z`) / 864e5), dinSerial = (z: number) => new Date(z * 864e5).toISOString().slice(0, 10);
/** 0 = luni … 6 = duminică. */
const saptamana = (z: number) => (z + 3) % 7, luni = (z: number) => z - saptamana(z);

export function motor({ locuri, d, o, oameni, externa }: Intrari) {
  const P = minute(o.start), Q = minute(o.stop), ORE = o.ore * 60, inc = o.cu_transport, loc = new Map(locuri.map(l => [l.id, l])), lucratoare = (z: number) => o.weekend || saptamana(z) < 5;
  const min = (a: string, b: string) => d(a, b).secunde / 60 * (1 + o.rezerva / 100), urm = (z: number) => { let x = z; while (!lucratoare(x)) x++; return x; };
  const saptamani = o.tip === 'turneu' ? (o.vineri ? 1 : o.saptamani) : o.tip === 'ieftin' ? 0 : 1, acasaVineri = o.tip === 'turneu' ? o.vineri : o.tip !== 'ieftin';
  const fereastra = (l: Loc, dur: number) => {
    if (!l.de_la && !l.pana_la) return { de: P, pana: Q }; const a = l.de_la ? minute(l.de_la) : P, b = l.pana_la ? minute(l.pana_la) : Q, peste = b <= a ? b + ZI : b;
    if (peste - a < dur) return { de: a, pana: a + dur }; const de = Math.max(a, P), pana = Math.min(peste, Q); return pana - de >= Math.min(dur, 30) ? { de, pana } : { de: a, pana: peste };
  };
  /** Un traseu: pleacă din bază, trece pe rând pe la opriri și se întoarce. */
  function simuleaza(s: Specificatie, de: Cursor): Traseu {
    const zile: ZiTraseu[] = [], zi0 = de.zi; let pos = '', c = { ...de }, proaspata = de.t <= P && !de.folosit, plecat = false; const avert: string[] = [];
    const nouaZi = (z: number, t: number, libera = false): ZiTraseu => { const x: ZiTraseu = { data: dinSerial(z), plecare: -1, sfarsit: t, drum: 0, munca: 0, metri: 0, opriri: [], acasa: false, libera }; zile.push(x); return x; };
    let zi = nouaZi(c.zi, c.t);
    const conduce = (m: number, metri: number, la = c.t) => { if (m <= 0) return; if (zi.plecare < 0) zi.plecare = la; zi.drum += m; zi.metri += metri; c.t = la + m; zi.sfarsit = c.t; if (inc) c.folosit += m; proaspata = false; plecat = true; };
    const ramas = () => Math.max(0, inc ? Math.min(Q - c.t, ORE - c.folosit) : Q + MARJA - c.t), plina = inc ? Math.min(Q - P, ORE) : Q + MARJA - P;
    const maine = (spreCasa = false) => { const t = Math.max(P, c.t + ODIHNA - ZI); let z = c.zi + 1; while (!lucratoare(z) && !spreCasa) { nouaZi(z, 0, true); z++; } c = { zi: z, t, folosit: 0 }; proaspata = true; zi = nouaZi(z, t); };
    for (const id of s.opriri) {
      const l = loc.get(id)!, drum = d(pos, id), f = fereastra(l, l.durata || o.durata); let L = min(pos, id), M = drum.metri, rest = l.durata || o.durata; const kmTotal = drum.metri, minTotal = L; if (s.zi_noua?.includes(id) && !proaspata) { if (pos && L <= ramas()) { conduce(L, M); L = 0; M = 0; } maine(); }
      for (let pas = 0; ; pas++) {
        const jos = f.de < P ? f.de - MARJA : inc ? P : P - MARJA, plec = proaspata ? Math.max(c.t > P ? c.t : jos, f.de - L) : c.t, sosire = plec + L, start = Math.max(sosire, f.de), stop = start + rest, ore = c.folosit + (inc ? L : 0) + rest;
        const opreste = (pana: number, cat: number): Oprire => { conduce(L, M, plec); if (zi.plecare < 0) zi.plecare = start; const x = { locatie: id, sosire, start, stop: pana, metri: kmTotal, drum: minTotal }; zi.opriri.push(x); zi.munca += cat; c.t = pana; c.folosit += cat; zi.sfarsit = pana; proaspata = false; plecat = true; L = 0; M = 0; return x; };
        if (stop <= f.pana + .01 && ore <= ORE + .01) { opreste(stop, rest); break; }
        // O intervenție mai lungă decât o zi se împarte; restul se face a doua zi.
        const incape = Math.min(f.pana - start, ORE - c.folosit - (inc ? L : 0)); if (proaspata && L < 1 && incape >= 30 && pas < 30) { opreste(start + incape, incape); rest -= incape; maine(); continue; }
        if (pas >= 30) { avert.push(id); opreste(stop, rest); break; }
        const r = ramas(); if (L > 0 && (pos || proaspata) && L <= r) { conduce(L, M); L = 0; M = 0; } else if (L > 0 && r > 30 && (proaspata || L > plina)) { const q = r / L; conduce(r, M * q); M -= M * q; L -= r; } maine();
      }
      pos = id;
    }
    if (plecat && pos) { let L = min(pos, ''), M = d(pos, '').metri; for (let pas = 0; pas < 20; pas++) { const r = ramas(); if (L <= r + .01) { conduce(L, M); break; } if (r > 30 && (proaspata || L > plina)) { const q = r / L; conduce(r, M * q); M -= M * q; L -= r; } maine(!acasaVineri); } }
    zi.acasa = true; zi.sfarsit = c.t; for (const z of zile) { z.metri = Math.round(z.metri); for (const k of ['plecare', 'sfarsit', 'drum', 'munca'] as const) z[k] = Math.round(z[k]); for (const x of z.opriri) for (const k of ['sosire', 'start', 'stop', 'drum'] as const) x[k] = Math.round(x[k]); }
    const ultimaLucrata = zile.reduce((m, z, i) => z.opriri.length ? i : m, 0), limita = luni(urm(zi0)) + 7 * saptamani - (o.weekend ? 1 : 3), depaseste = saptamani > 0 && (acasaVineri ? c.zi > limita : zi0 + ultimaLucrata > limita || c.zi > limita + 1);
    return { opriri: s.opriri, zi_noua: (s.zi_noua || []).filter(x => s.opriri.includes(x)), zile, nopti: zile.length - 1, metri: zile.reduce((a, z) => a + z.metri, 0), drum: zile.reduce((a, z) => a + z.drum, 0), munca: zile.reduce((a, z) => a + z.munca, 0), depaseste, nepotrivite: avert, ...(s.fixata ? { fixata: s.fixata } : {}), ...(s.nota ? { nota: s.nota } : {}) };
  }
  const capat = (t: Traseu): Cursor => { const z = t.zile[t.zile.length - 1]; return { zi: serial(z.data), t: z.sfarsit, folosit: z.munca + (inc ? z.drum : 0) }; };
  const inceput = (): Cursor => ({ zi: urm(serial(o.prima_zi)), t: P, folosit: 0 }), dimineata = (z: number): Cursor => ({ zi: urm(z), t: P, folosit: 0 });
  /** Următorul traseu pornește în aceeași zi dacă se termină tot atunci; altfel dimineața sau, ca să nu prindă weekendul pe drum, luni. */
  function aseaza(s: Specificatie, c: Cursor): Traseu {
    if (c.t > P || c.folosit) { if (c.t < Q - 30) { const t = simuleaza(s, c); if (t.zile.length === 1 && !t.depaseste) return t; } c = dimineata(Math.max(c.zi + 1, c.zi + (c.t > ZI ? 1 : 0))); }
    const t = simuleaza(s, c); if (saptamana(c.zi) === 0 || !t.depaseste && (saptamani || !t.zile.some(z => z.libera))) return t; const l = simuleaza(s, dimineata(luni(c.zi) + 7)); return l.depaseste || !t.depaseste && l.nopti >= t.nopti ? t : l;
  }
  /** Un traseu cu ziua plecării aleasă pleacă exact atunci; următoarele se așază după el. */
  function programeaza(s: readonly Specificatie[]): Traseu[] { let c = inceput(), primul = true; return s.filter(x => x.opriri.length).map(x => { const zi = x.fixata ? serial(x.fixata) : 0, t = zi ? simuleaza(x, { zi, t: P, folosit: 0 }) : aseaza(x, c); if (zi && !primul && (c.zi > zi || c.zi === zi && (c.t > P || c.folosit > 0))) t.suprapus = true; primul = false; c = capat(t); return t; }); }

  const cost = (l: readonly Pick<Traseu, 'zile' | 'metri' | 'nopti'>[]) => { const zile = new Set(l.flatMap(t => t.zile.map(z => z.data))).size, nopti = l.reduce((a, t) => a + t.nopti, 0), km = l.reduce((a, t) => a + t.metri, 0) / 1000; return { km: externa ? 0 : km * o.cost_km, diurna: externa ? 0 : zile * o.diurna * oameni, cazare: externa ? 0 : nopti * o.cazare }; };
  const suma = (x: ReturnType<typeof cost>) => x.km + x.diurna + x.cazare;
  function rezumat(l: readonly Traseu[]): Rezumat {
    const zile = l.flatMap(t => t.zile), distincte = [...new Set(zile.map(z => z.data))].sort(), cuLucru = new Set(zile.filter(z => z.opriri.length).map(z => z.data)).size, locatii = new Set(l.flatMap(t => t.opriri)).size, x = cost(l), lucrate = new Set(zile.filter(z => !z.libera).map(z => z.data)).size;
    return { trasee: l.length, locatii, zile: distincte.length, zile_lucrate: lucrate, metri: l.reduce((a, t) => a + t.metri, 0), nopti: l.reduce((a, t) => a + t.nopti, 0), media: cuLucru ? locatii / cuLucru : 0, drum: l.reduce((a, t) => a + t.drum, 0), munca: l.reduce((a, t) => a + t.munca, 0), prima: distincte[0] || '', ultima: distincte.at(-1) || '', cost: x, total: suma(x) };
  }

  // ---- Ordinea opririlor ----
  const sim = (a: string, b: string) => (d(a, b).secunde + d(b, a).secunde) / 2;
  /** Cel mai apropiat vecin, apoi îndreptarea traseului prin inversarea și mutarea bucăților. */
  function ordoneaza(ids: readonly string[]): string[] {
    if (ids.length < 2) return [...ids]; const rest = new Set(ids), r = ['']; while (rest.size) { let b = '', m = Infinity; for (const x of rest) { const t = sim(r[r.length - 1], x); if (t < m) { m = t; b = x; } } rest.delete(b); r.push(b); }
    const n = r.length, la = (i: number) => r[i % n]; for (let tura = 0, mai = true; mai && tura < 60; tura++) {
      mai = false; for (let i = 0; i < n - 1; i++) for (let j = i + 2; j < n; j++) { if (sim(la(i), la(i + 1)) + sim(la(j), la(j + 1)) - sim(la(i), la(j)) - sim(la(i + 1), la(j + 1)) > 1) { for (let a = i + 1, b = j; a < b; a++, b--) [r[a], r[b]] = [r[b], r[a]]; mai = true; } }
      for (let k = 1; k <= 3; k++) for (let i = 1; i + k <= n; i++) { const a = r[i - 1], b = r[i], c = r[i + k - 1], e = la(i + k), scot = sim(a, b) + sim(c, e) - sim(a, e); let bun = 1, unde = -1; for (let j = 0; j < n; j++) { if (j >= i - 1 && j < i + k) continue; const p = r[j], q = la(j + 1), x = scot - sim(p, b) - sim(c, q) + sim(p, q); if (x > bun) { bun = x; unde = j; } } if (unde >= 0) { const s = r.splice(i, k); r.splice(unde > i ? unde - k + 1 : unde + 1, 0, ...s); mai = true; } }
    }
    return r.slice(1);
  }
  const cuProgram = (l: readonly string[]) => l.filter(x => loc.get(x)!.de_la || loc.get(x)!.pana_la);
  /** Locațiile cu interval orar se mută acolo unde traseul se termină cel mai devreme. */
  function potriveste(ids: string[]): string[] {
    const nota = (l: string[]) => { const t = simuleaza({ opriri: l }, dimineata(luni(serial(o.prima_zi)) + 7)), z = t.zile[t.zile.length - 1]; return t.zile.length * ZI + z.sfarsit + t.drum / 10; }; let bun = nota(ids), sens = [...ids].reverse(); if (nota(sens) < bun - 1) { ids = sens; bun = nota(ids); }
    if (ids.length > 60) return ids; for (const x of cuProgram(ids)) for (let i = 0; i < ids.length; i++) { sens = ids.filter(y => y !== x); sens.splice(i, 0, x); const q = nota(sens); if (q < bun - 1) { bun = q; ids = sens; } } return ids;
  }
  const bune = (ids: string[]) => cuProgram(ids).length || ids.length < 60 ? potriveste(ordoneaza(ids)) : ordoneaza(ids);
  function zone(ids: readonly string[], km: number): string[][] {
    const rest = [...ids].sort((a, b) => sim('', b) - sim('', a)), g: string[][] = []; while (rest.length) { const s = rest.shift()!, z = [s]; for (let i = rest.length - 1; i >= 0; i--) if (d(s, rest[i]).metri <= km * 1000) z.push(rest.splice(i, 1)[0]); g.push(z.length > 1 ? bune(z) : z); } return g;
  }
  /** Un tur mare, tăiat acolo unde s-a umplut săptămâna. */
  function turneu(ids: readonly string[]): Specificatie[] {
    const r: Specificatie[] = []; let c = inceput(), acum: string[] = [], pus: Traseu | null = null;
    for (const x of ordoneaza(ids)) { const t = aseaza({ opriri: [...acum, x] }, c); if (pus && (t.depaseste || t.zile[0].data !== pus.zile[0].data)) { r.push({ opriri: acum }); c = capat(pus); acum = [x]; pus = aseaza({ opriri: acum }, c); } else { acum.push(x); pus = t; } }
    if (acum.length) r.push({ opriri: acum }); return r.map(s => { const b = bune(s.opriri), de = dimineata(luni(serial(o.prima_zi)) + 7), vechi = simuleaza(s, de), nou = simuleaza({ opriri: b }, de); return nou.depaseste && !vechi.depaseste || nou.zile.length > vechi.zile.length ? s : { opriri: b }; });
  }
  /** Zonele se leagă două câte două cât timp drumul comun iese în câștig. */
  function leaga(start: string[][], castig: (a: Traseu, b: Traseu, ab: Traseu) => number): string[][] {
    const de = dimineata(luni(serial(o.prima_zi)) + 7), sm = (l: string[]) => simuleaza({ opriri: l }, de); let nr = 0; const t = new Map(start.map(l => [nr++, { l, s: sm(l) }])), per = new Map<string, { a: number; b: number; l: string[]; s: Traseu; c: number }>();
    const incearca = (a: number, b: number) => { const A = t.get(a)!, B = t.get(b)!; let bun: { l: string[]; s: Traseu; c: number } | null = null; for (const x of [A.l, [...A.l].reverse()]) for (const y of [B.l, [...B.l].reverse()]) { const l = [...x, ...y], s = sm(l); if (s.depaseste) continue; const c = castig(A.s, B.s, s); if (c > .01 && (!bun || c > bun.c)) bun = { l, s, c }; } if (bun) per.set(`${a}|${b}`, { a, b, ...bun }); };
    const vecini = (a: number, doar?: Set<number>) => [...t.keys()].filter(b => b !== a && (!doar || doar.has(b))).map(b => { const A = t.get(a)!.l, B = t.get(b)!.l; return { b, m: Math.min(...[A[0], A[A.length - 1]].flatMap(x => [B[0], B[B.length - 1]].map(y => sim(x, y)))) }; }).sort((x, y) => x.m - y.m).slice(0, 12).map(x => x.b);
    for (const a of t.keys()) for (const b of vecini(a)) if (!per.has(`${b}|${a}`)) incearca(a, b);
    for (;;) { let bun: { a: number; b: number; l: string[]; s: Traseu; c: number } | null = null; for (const p of per.values()) if (!bun || p.c > bun.c) bun = p; if (!bun) break; t.delete(bun.a); t.delete(bun.b); for (const [k, p] of per) if ([bun.a, bun.b].includes(p.a) || [bun.a, bun.b].includes(p.b)) per.delete(k); const n = nr++; t.set(n, { l: bun.l, s: bun.s }); for (const b of vecini(n)) incearca(n, b); }
    return [...t.values()].map(x => { const b = bune(x.l), s = sm(b); return !s.depaseste && s.zile.length <= x.s.zile.length && s.metri <= x.s.metri * 1.001 ? b : x.l; });
  }
  /** Traseele scurte umplu zilele rămase din săptămână. */
  function impacheteaza(g: string[][]): Specificatie[] {
    const de = dimineata(luni(serial(o.prima_zi)) + 7), rest = g.map(l => ({ l, n: simuleaza({ opriri: l }, de) })).sort((a, b) => b.n.zile.length - a.n.zile.length || b.n.drum - a.n.drum), r: Specificatie[] = []; let c = inceput();
    while (rest.length) { let k = 0, bun = Infinity; rest.forEach((x, i) => { const t = aseaza({ opriri: x.l }, c), gol = serial(t.zile[0].data) - c.zi; if (gol < bun) { bun = gol; k = i; } }); const [x] = rest.splice(k, 1), s = { opriri: x.l }; r.push(s); c = capat(aseaza(s, c)); } return r;
  }
  function genereaza(): Specificatie[] {
    const ids = locuri.map(l => l.id); if (!ids.length) return []; if (o.tip === 'turneu') return turneu(ids); if (o.tip === 'locatie') return impacheteaza(zone(ids, o.zona));
    if (o.tip === 'saptamani') return impacheteaza(leaga(zone(ids, Math.min(o.zona, 15)), (a, b, ab) => a.drum + b.drum - ab.drum));
    const c1 = (x: Traseu) => suma(cost([x])), propuneri = [impacheteaza(leaga(zone(ids, Math.min(o.zona, 15)), (a, b, ab) => c1(a) + c1(b) - c1(ab)))];
    for (const x of [{ tip: 'turneu', vineri: true }, { tip: 'turneu', vineri: false, saptamani: 0 }, { tip: 'turneu', vineri: false, saptamani: 1 }, { tip: 'saptamani' }, { tip: 'locatie' }] as Partial<Optiuni>[]) propuneri.push(motor({ locuri, d, o: { ...o, ...x }, oameni, externa }).genereaza());
    return propuneri.map(s => { const r = rezumat(programeaza(s)); return { s, c: r.total, z: r.zile }; }).sort((a, b) => a.c - b.c || a.z - b.z)[0].s;
  }
  return { genereaza, programeaza, rezumat };
}
export function planEchipa(i: Intrari, s?: readonly Specificatie[]): PlanEchipa { const m = motor(i), trasee = m.programeaza(s ?? m.genereaza()); return { trasee, rezumat: m.rezumat(trasee) }; }
