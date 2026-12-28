"""Descarcă din Overture Maps (date deschise, în mare parte OpenStreetMap) ce trebuie pentru harta României.
Folosire: python date.py <versiune, ex. 2026-12-16.0> <dosar>"""
import os, sys
from concurrent.futures import ThreadPoolExecutor
import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs, pyarrow.parquet as pq
versiune, dosar = sys.argv[1], sys.argv[2]; os.makedirs(dosar, exist_ok=True)
s3 = fs.S3FileSystem(anonymous=True, region='us-west-2'); x = lambda n: pc.field('bbox', n)
zona = (x('xmax') > 20.2) & (x('xmin') < 30.1) & (x('ymax') > 43.6) & (x('ymin') < 48.3); ro = pc.field('country') == 'RO'
SURSE = {
    'segment': ('theme=transportation/type=segment', 'id,geometry,subtype,class,names,connectors,access_restrictions,speed_limits', zona),
    'division': ('theme=divisions/type=division', 'id,geometry,names,subtype,class,country,region,population', zona),
    'arii': ('theme=divisions/type=division_area', 'id,geometry,names,subtype,class,region', ro),
    'place': ('theme=places/type=place', 'id,geometry,names,basic_category,confidence,addresses,operating_status', zona),
}
def ia(nume):
    cale, coloane, filtru = SURSE[nume]
    t = ds.dataset(f'overturemaps-us-west-2/release/{versiune}/{cale}', filesystem=s3, format='parquet').to_table(columns=coloane.split(','), filter=filtru)
    pq.write_table(t, f'{dosar}/{nume}.parquet', compression='zstd'); print(nume, t.num_rows, flush=True)
with ThreadPoolExecutor(2) as e: list(e.map(ia, SURSE))
