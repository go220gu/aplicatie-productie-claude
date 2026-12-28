"""Din datele descărcate face indexul de căutare (cautare.tsv), rețeaua rutieră (drumuri.bin), etichetele și limitele.
Folosire: python indexuri.py <dosar date> <dosar ieșire>"""
import collections, json, math, struct, sys, time
import numpy as np, pyarrow.parquet as pq, shapely
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
D, O = sys.argv[1], sys.argv[2]; T = time.time()
def zi(*a): print(int(time.time() - T), *a, flush=True)
prim = lambda n: ' '.join(((n or {}).get('primary') or '').split())

arii = pq.read_table(f'{D}/arii.parquet').to_pylist()
for a in arii: a['g'] = shapely.from_wkb(a['geometry'])
tara = max((a['g'] for a in arii if a['subtype'] == 'country'), key=lambda g: g.area); shapely.prepare(tara)
judete = [a for a in arii if a['subtype'] == 'region' and a['class'] == 'land']; comune = [a for a in arii if a['subtype'] == 'county' and a['class'] == 'land']; localitati = [a for a in arii if a['subtype'] == 'locality' and a['class'] == 'land']
curat = lambda n: n.replace('Județul ', '').replace('Comuna ', '').replace('Municipiul ', '').strip()
def in_arii(lista, puncte):
    """Pentru fiecare punct, cea mai mică arie care îl conține, sau -1."""
    r = np.full(len(puncte), -1); g = [a['g'] for a in lista]; i, j = shapely.STRtree(g).query(puncte, predicate='within')
    o = np.argsort(-shapely.area(g)[j], kind='stable'); r[i[o]] = j[o]; return r

div = [d for d in pq.read_table(f'{D}/division.parquet').to_pylist() if d['country'] == 'RO' and prim(d['names']) and d['subtype'] in ('locality', 'macrohood', 'neighborhood')]
dg = shapely.from_wkb([d['geometry'] for d in div]); sate = [i for i, d in enumerate(div) if d['subtype'] == 'locality']; arbore = shapely.STRtree(dg[sate])
def unde(puncte):
    """(localitate, comună sau sector, județ) pentru fiecare punct."""
    l, c, j = in_arii(localitati, puncte), in_arii(comune, puncte), in_arii(judete, puncte); apropiat = arbore.nearest(puncte); r = []
    for k in range(len(puncte)):
        com = curat(prim(comune[c[k]]['names'])) if c[k] >= 0 else ''; loc = curat(prim(localitati[l[k]]['names'])) if l[k] >= 0 else curat(prim(div[sate[apropiat[k]]]['names'])); jud = curat(prim(judete[j[k]]['names'])) if j[k] >= 0 else ''
        # În București, „localitatea” din date este sectorul.
        if jud == 'București': loc, com = 'București', loc if loc.startswith('Sector') else com
        r.append((loc, com, jud))
    return r
randuri = []
GRAD = {'city': 5, 'town': 4, 'village': 3, 'hamlet': 2}
for d, p, (loc, com, jud) in zip(div, dg, unde(dg)):
    e = d['subtype'] == 'locality'; randuri.append(('L' if e else 'C', curat(prim(d['names'])), '' if e else loc, com if com != curat(prim(d['names'])) else '', jud, p.y, p.x, GRAD.get(d['class'], 1) if e else 1))
json.dump({'type': 'FeatureCollection', 'features': [{'type': 'Feature', 'geometry': {'type': 'Point', 'coordinates': [round(p.x, 5), round(p.y, 5)]}, 'properties': {'n': curat(prim(d['names'])), 'g': GRAD.get(d['class'], 1) if d['subtype'] == 'locality' else 0, 'p': d['population'] or 0}} for d, p in zip(div, dg)]}, open(f'{O}/locuri.json', 'w'), ensure_ascii=False, separators=(',', ':'))
json.dump({'type': 'FeatureCollection', 'features': [{'type': 'Feature', 'geometry': json.loads(shapely.to_geojson(shapely.set_precision(g.simplify(.001), .0001))), 'properties': {'t': t}} for g, t in [(j['g'].boundary, 0) for j in judete] + [(tara.boundary, 1)]]}, open(f'{O}/limite.json', 'w'), separators=(',', ':'))
zi('locuri', len(randuri))

CLASE = {'motorway': 115, 'trunk': 80, 'primary': 65, 'secondary': 55, 'tertiary': 45, 'unclassified': 35, 'residential': 28, 'living_street': 15, 'unknown': 25}
t = pq.read_table(f'{D}/segment.parquet'); t = t.filter(np.isin(t['class'].to_numpy(zero_copy_only=False).astype(str), list(CLASE)) & (t['subtype'].to_numpy(zero_copy_only=False) == 'road'))
geo = shapely.from_wkb(t['geometry'].to_numpy(zero_copy_only=False)); mij = shapely.line_interpolate_point(geo, .5, normalized=True); ok = shapely.contains_xy(tara, shapely.get_x(mij), shapely.get_y(mij))
t, geo, mij = t.filter(ok), geo[ok], mij[ok]; zi('drumuri', len(geo))

# ---- Străzi: un rând pentru fiecare nume dintr-o localitate ----
nume = [prim(n) for n in t['names'].to_pylist()]; cu = [i for i, n in enumerate(nume) if n]; loc = unde(mij[cu]); lung = shapely.length(geo); grup = collections.defaultdict(list)
for i, l in zip(cu, loc): grup[(nume[i], *l)].append(i)
for (n, l, c, j), ids in grup.items():
    xs, ys = shapely.get_x(mij[ids]), shapely.get_y(mij[ids]); w = lung[ids] + 1e-9; cx, cy = np.average(xs, weights=w), np.average(ys, weights=w); k = int(np.argmin((xs - cx) ** 2 + (ys - cy) ** 2)); randuri.append(('S', n, l, c if c != l else '', j, ys[k], xs[k], 1))
zi('străzi', len(grup))

# ---- Rețeaua rutieră ----
rad = math.pi / 180; noduri = {}; nx, ny = [], []; E = []  # (a, b, metri, viteză, sensuri, puncte)
def nod(cid, p):
    i = noduri.get(cid)
    if i is None: i = noduri[cid] = len(nx); nx.append(p[0]); ny.append(p[1])
    return i
def metri(c): d = np.diff(c, axis=0); return np.hypot(d[:, 0] * np.cos(c[:-1, 1] * rad), d[:, 1]) * 111320
MASINA = {'motor_vehicle', 'car', 'vehicle'}
for g, clasa, con, acces, vit in zip(geo, t['class'].to_pylist(), t['connectors'].to_pylist(), t['access_restrictions'].to_pylist(), t['speed_limits'].to_pylist()):
    sens, inchis = 3, False
    for a in acces or []:
        w = a['when'] or {}
        if w.get('during') or w.get('vehicle') or a.get('between'): continue
        if w.get('mode') and not MASINA & set(w['mode']): continue
        if w.get('using') or w.get('recognized'): continue
        if a['access_type'] == 'denied':
            if w.get('heading') == 'backward': sens &= 1
            elif w.get('heading') == 'forward': sens &= 2
            else: inchis = True
        elif not w.get('heading') and w.get('mode'): inchis = False
    if inchis or not sens: continue
    v = CLASE[clasa]
    for s in vit or []:
        if s['max_speed'] and not s.get('between') and not (s['when'] or {}).get('during') and not (s['when'] or {}).get('vehicle'): v = min(v, s['max_speed']['value'] * .8)
    c = shapely.get_coordinates(g); m = metri(c); s = np.concatenate([[0], np.cumsum(m)]); L = s[-1]
    if L <= 0: continue
    cc = sorted(con, key=lambda q: q['at']); ant = None
    for q in cc:
        d = q['at'] * L; p = (np.interp(d, s, c[:, 0]), np.interp(d, s, c[:, 1])); n = nod(q['connector_id'], p)
        if ant is not None and d > ant[1]:
            intre = c[(s > ant[1] + .01) & (s < d - .01)]; E.append((ant[0], n, d - ant[1], max(8, round(v)), sens, [ant[2], *map(tuple, intre), p]))
        ant = (n, d, p)
zi('muchii', len(E), 'noduri', len(nx))
# Insulele izolate (curți, parcări) ar opri traseul; se păstrează rețeaua legată.
N = len(nx); a = np.array([e[0] for e in E]); b = np.array([e[1] for e in E]); _, et = connected_components(coo_matrix((np.ones(len(E)), (a, b)), (N, N)), directed=False); mare = np.bincount(et).argmax(); E = [e for e in E if et[e[0]] == mare]
# Nodurile prin care drumul doar continuă se topesc în muchia lor.
vec = collections.defaultdict(list)
for i, e in enumerate(E): vec[e[0]].append(i); vec[e[1]].append(i)
inv = lambda s: (s & 1) << 1 | s >> 1
for n in list(vec):
    v = vec[n]
    if len(v) != 2 or v[0] == v[1]: continue
    p, q = E[v[0]], E[v[1]]
    if p[1] != n: p = (p[1], p[0], p[2], p[3], inv(p[4]), p[5][::-1])
    if q[0] != n: q = (q[1], q[0], q[2], q[3], inv(q[4]), q[5][::-1])
    if p[1] != n or q[0] != n or p[4] != q[4] or p[0] == q[1] or p[0] == n or q[1] == n: continue
    timp = p[2] / p[3] + q[2] / q[3]; m = p[2] + q[2]; E[v[0]] = (p[0], q[1], m, max(8, m / timp), p[4], p[5] + q[5][1:]); E[v[1]] = None; vec[q[1]] = [v[0] if k == v[1] else k for k in vec[q[1]]]; del vec[n]
E = [e for e in E if e]; idn = {}; ordine = []
for e in E:
    for n in e[:2]:
        if n not in idn: idn[n] = len(ordine); ordine.append(n)
zi('după contopire', len(E), len(ordine))
geom, off = bytearray(), []
def var(v):
    v = v << 1 if v >= 0 else (-v << 1) - 1
    while v > 127: geom.append(v & 127 | 128); v >>= 7
    geom.append(v)
for e in E:
    off.append(len(geom)); linie = shapely.get_coordinates(shapely.LineString(e[5]).simplify(3e-5)); q = np.round(linie * 1e5).astype(int).tolist(); var(len(q)); px = py = 0
    for x, y in q: var(x - px); var(y - py); px, py = x, y
bloc = [np.array([round(nx[n] * 1e5) for n in ordine], '<i4'), np.array([round(ny[n] * 1e5) for n in ordine], '<i4'), np.array([idn[e[0]] for e in E], '<u4'), np.array([idn[e[1]] for e in E], '<u4'), np.array([round(e[2] * 10) for e in E], '<u4'), np.array(off + [len(geom)], '<u4'), np.array([round(e[3]) for e in E], 'u1'), np.array([e[4] for e in E], 'u1')]
with open(f'{O}/drumuri.bin', 'wb') as f:
    f.write(struct.pack('<4sIII', b'CDR1', len(ordine), len(E), len(geom)))
    for x in bloc: f.write(x.tobytes())
    f.write(geom)
zi('rețea scrisă')

# ---- Firme și obiective, numai cele sigure ----
pl = [p for p in pq.read_table(f'{D}/place.parquet').to_pylist() if (p['confidence'] or 0) >= .85 and p['operating_status'] in (None, 'open') and 2 < len(prim(p['names'])) < 80]
pg = shapely.from_wkb([p['geometry'] for p in pl]); inRo = shapely.contains_xy(tara, shapely.get_x(pg), shapely.get_y(pg)); pl = [p for p, k in zip(pl, inRo) if k]; pg = pg[inRo]; vazut = set()
for p, g, (l, c, j) in zip(pl, pg, unde(pg)):
    ad = ' '.join((((p['addresses'] or [{}])[0] or {}).get('freeform') or '').split()); cheie = (prim(p['names']).lower(), l, ad.lower())
    if cheie in vazut: continue
    vazut.add(cheie); randuri.append(('P', prim(p['names']), l, ad[:90], j, g.y, g.x, 1))
with open(f'{O}/cautare.tsv', 'w', encoding='utf-8') as f:
    for r in randuri: f.write('\t'.join([*(str(x).replace('\t', ' ') for x in r[:5]), f'{r[5]:.5f}', f'{r[6]:.5f}', str(r[7])]) + '\n')
zi('gata', collections.Counter(r[0] for r in randuri))
