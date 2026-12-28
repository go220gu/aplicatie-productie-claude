"""Drumurile pentru plăcile 5–13: bucățile cu același nume și aceeași clasă se unesc. Folosire: python linii.py <date> <ieșire.geojsonl>"""
import json, sys, numpy as np, pyarrow.parquet as pq, shapely
K = {'motorway': 1, 'trunk': 2, 'primary': 3, 'secondary': 4, 'tertiary': 5, 'unclassified': 6, 'residential': 6, 'living_street': 6, 'unknown': 6}
tara = max((shapely.from_wkb(a['geometry']) for a in pq.read_table(f'{sys.argv[1]}/arii.parquet').to_pylist() if a['subtype'] == 'country'), key=lambda g: g.area).buffer(.03); shapely.prepare(tara)
t = pq.read_table(f'{sys.argv[1]}/segment.parquet', columns=['subtype', 'class', 'names', 'geometry']); st, cl = t['subtype'].to_pylist(), t['class'].to_pylist()
ales = np.array([(s == 'road' and c in K) or (s == 'rail' and c in ('standard_gauge', 'narrow_gauge', 'unknown', 'light_rail')) for s, c in zip(st, cl)]); t = t.filter(ales); g = shapely.from_wkb(t['geometry'].to_numpy(zero_copy_only=False)); p = shapely.line_interpolate_point(g, .5, normalized=True); ok = shapely.contains_xy(tara, shapely.get_x(p), shapely.get_y(p)); t, g = t.filter(ok), g[ok]
grup = {}
for i, (s, c, n) in enumerate(zip(t['subtype'].to_pylist(), t['class'].to_pylist(), t['names'].to_pylist())): grup.setdefault((K[c] if s == 'road' else 0, ((n or {}).get('primary') or '') if s == 'road' else ''), []).append(i)
n = 0
with open(sys.argv[2], 'w', encoding='utf-8') as f:
    for (k, nume), ids in grup.items():
        for l in shapely.get_parts(shapely.line_merge(shapely.multilinestrings(g[ids]))):
            n += 1; f.write(json.dumps([k, nume, np.round(shapely.get_coordinates(l), 5).tolist()], ensure_ascii=False, separators=(',', ':')) + '\n')
print(n, 'linii')
