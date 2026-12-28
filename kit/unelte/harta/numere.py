"""Numerele de casă din OpenStreetMap: indexul de căutare (numere.tsv, plus străzile care lipseau din cautare.tsv) și plăcile desenate (numere.mbtiles).
Intrare: rânduri „id, lon, lat, număr, stradă, oraș, loc, cod” separate prin tab, făcute de numere-osm.c din fișierul OSM.
Folosire: python numere.py <arii.parquet> <cautare.tsv vechi> <dosar ieșire> <n.tsv> [w.tsv]   (apoi: pmtiles convert numere.mbtiles numere.pmtiles)"""
import collections, gzip, math, os, re, sqlite3, sys, unicodedata
from multiprocessing import Pool
import mapbox_vector_tile as mvt, numpy as np, pyarrow.parquet as pq, shapely
from shapely import wkb
COM = set('strada str st bulevardul bulevard bd bdul blvd calea cal soseaua sos aleea al intrarea intr piata pta drumul dr splaiul spl prelungirea prel fundatura fdt ulita'.split())
def nz(t): return re.sub('[^a-z0-9]+', ' ', ''.join(c for c in unicodedata.normalize('NFD', t) if not unicodedata.combining(c)).lower()).strip()
def miez(t): c = nz(t).split(); return ' '.join([x for x in c if x not in COM] or c)
def km(x, y, a, b): return math.hypot((x - a) * .7, y - b) * 111
Z = 14; N = 2 ** Z
def placa(a):
    (x, y), pct = a; f = [{'geometry': {'type': 'Point', 'coordinates': (px, py)}, 'properties': {'n': n}} for px, py, n in pct]
    return x, y, gzip.compress(mvt.encode([{'name': 'nr', 'features': f}], default_options={'y_coord_down': True}), 9)
def main():
    arii, vechi, iesire, *surse = sys.argv[1:]
    tara = max((wkb.loads(r['geometry']) for r in pq.read_table(arii).to_pylist() if r['subtype'] == 'country'), key=lambda g: g.area); shapely.prepare(tara)
    r = [l.rstrip('\n').split('\t') for s in surse for l in open(s, encoding='utf8', errors='replace')]; r = [p for p in r if len(p) >= 6 and re.match(r'\d{1,4}\b|\d{1,4}[a-zA-Z]', p[3])]
    xy = np.array([(float(p[1]), float(p[2])) for p in r]); r = [(float(x), float(y), re.sub(r'[\s,;:\t]+', ' ', p[3]).strip()[:10].upper(), p[4], p[5]) for p, (x, y), o in zip(r, xy, shapely.contains_xy(tara, xy[:, 0], xy[:, 1])) if o]
    # Aceeași adresă apare și ca punct, și pe clădire.
    vazut, unice = {}, []
    for a in r:
        k = (a[2], miez(a[3])); l = vazut.setdefault(k, []) if k[1] else vazut.setdefault((a[2], round(a[0], 3), round(a[1], 3)), [])
        if any(km(a[0], a[1], *q) < .03 for q in l): continue
        l.append(a[:2]); unice.append(a)
    linii = open(vechi, encoding='utf8').read().rstrip('\n').split('\n'); strazi, sate = collections.defaultdict(list), collections.defaultdict(list)
    for i, l in enumerate(linii):
        p = l.split('\t'); x, y = float(p[6]), float(p[5])
        if p[0] == 'S': strazi[miez(p[1])].append((x, y, i))
        if p[0] == 'L': sate[(int(x * 10), int(y * 10))].append((x, y, i, p))
    aproape = lambda x, y: [q for a in (-1, 0, 1) for b in (-1, 0, 1) for q in sate.get((int(x * 10) + a, int(y * 10) + b), [])]
    gasite, orfane, fara = collections.defaultdict(dict), collections.defaultdict(list), 0
    for x, y, n, s, o in unice:
        if s:
            c = min(((km(x, y, a, b), i) for a, b, i in strazi.get(miez(s), [])), default=(99, 0))
            if c[0] < 5: gasite[c[1]].setdefault(n, (x, y))
            else: orfane[miez(s)].append((x, y, n, s, o))
            continue
        # La sate casa are doar număr. În orașe un număr fără stradă nu ajută la căutare.
        c = min(((km(x, y, q[0], q[1]), q) for q in aproape(x, y) if not o or nz(o) in (nz(q[3][1]), nz(q[3][3]))), default=None, key=lambda t: t[0])
        if c and c[0] < 4 and int(c[1][3][7]) <= 3: gasite[c[1][2]].setdefault(n, (x, y))
        else: fara += 1
    noi = 0
    for l in orfane.values():
        while l:
            x, y, _, s, _ = l[0]; grup = [a for a in l if km(x, y, a[0], a[1]) < 4]; l[:] = [a for a in l if km(x, y, a[0], a[1]) >= 4]; oras = nz(collections.Counter(a[4] for a in grup).most_common(1)[0][0])
            c = sorted(((km(x, y, q[0], q[1]) - (50 if oras and nz(q[3][1]) == oras else 0), q) for q in aproape(x, y)), key=lambda t: t[0])
            if not c: continue
            p = c[0][1][3]; mx, my = sorted(a[0] for a in grup)[len(grup) // 2], sorted(a[1] for a in grup)[len(grup) // 2]; linii.append('\t'.join(['S', re.sub(r'\s+', ' ', s), p[1], p[3], p[4], f'{my:.5f}', f'{mx:.5f}', p[7]])); noi += 1
            for a in grup: gasite[len(linii) - 1].setdefault(a[2], a[:2])
    with open(f'{iesire}/cautare.tsv', 'w', encoding='utf8') as f: f.write('\n'.join(linii) + '\n')
    with open(f'{iesire}/numere.tsv', 'w', encoding='utf8') as f:
        for i in sorted(gasite): f.write(f"{i}\t{';'.join(f'{n},{round(x * 1e5)},{round(y * 1e5)}' for n, (x, y) in gasite[i].items())}\n")
    pl = collections.defaultdict(list)
    for x, y, n, *_ in unice:
        tx = (x + 180) / 360 * N; ty = (1 - math.asinh(math.tan(math.radians(y))) / math.pi) / 2 * N; pl[(int(tx), int(ty))].append((round((tx % 1) * 4096), round((ty % 1) * 4096), n))
    db = f'{iesire}/numere.mbtiles'
    if os.path.exists(db): os.remove(db)
    c = sqlite3.connect(db); c.executescript('CREATE TABLE metadata(name TEXT, value TEXT); CREATE TABLE tiles(zoom_level INTEGER, tile_column INTEGER, tile_row INTEGER, tile_data BLOB); CREATE UNIQUE INDEX t ON tiles(zoom_level, tile_column, tile_row);')
    c.executemany('INSERT INTO metadata VALUES(?,?)', {'name': 'Craftelis numere', 'format': 'pbf', 'compression': 'gzip', 'minzoom': str(Z), 'maxzoom': str(Z), 'bounds': '20.15,43.55,30.1,48.35', 'json': '{"vector_layers":[{"id":"nr","fields":{"n":"String"}}]}'}.items())
    with Pool() as p: c.executemany('INSERT INTO tiles VALUES(?,?,?,?)', ((Z, x, N - 1 - y, sqlite3.Binary(d)) for x, y, d in p.imap_unordered(placa, sorted(pl.items()), 50)))
    c.commit(); c.close(); print(f'{len(unice)} adrese, {sum(map(len, gasite.values()))} de căutat pe {len(gasite)} străzi și sate, {noi} străzi noi, {fara} numai desenate, {len(pl)} plăci')
if __name__ == '__main__': main()
