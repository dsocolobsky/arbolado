"""Generate the static map catalogue and print geometry. Python 3, stdlib only."""
import argparse
import collections
import csv
import json
import math
import pathlib
import re
import unicodedata
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
SOURCES = {
    'arbolado_lineal.csv': 'https://cdn.buenosaires.gob.ar/datosabiertos/datasets/atencion-ciudadana/arbolado-publico-lineal/arbolado-publico-lineal-2017-2018.csv',
    'arbolado_verdes.csv': 'https://cdn.buenosaires.gob.ar/datosabiertos/datasets/ministerio-de-espacio-publico-e-higiene-urbana/arbolado-espacios-verdes/arbolado-en-espacios-verdes.csv',
    'perimetro.geojson': 'https://cdn.buenosaires.gob.ar/datosabiertos/datasets/innovacion-transformacion-digital/perimetro/perimetro.geojson',
    'calles.geojson': 'https://cdn.buenosaires.gob.ar/datosabiertos/datasets/jefatura-de-gabinete-de-ministros/calles/callejero.geojson',
}
UNKNOWN = {'', 'sin identificar', 'no identificado', 'no identificada',
           'sin dato', 'sin datos', 'no determinado', 'no determinable', 'desconocido', 'nan'}


def fold(s):
    chars = unicodedata.normalize('NFKD', s.casefold())
    return ''.join(c for c in chars if not unicodedata.combining(c))


def taxon(s):
    # Repair orthographic differences without guessing biological synonymy.
    return ' '.join(fold(s).split())


def dump(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')


def cache(name):
    if name.endswith('.csv') and (ROOT / name).exists():
        return ROOT / name
    dst = ROOT / '.input' / name
    dst.parent.mkdir(exist_ok=True)
    if not dst.exists():
        tmp = dst.with_suffix(dst.suffix + '.download')
        with urllib.request.urlopen(SOURCES[name], timeout=90) as response, tmp.open('wb') as output:
            while chunk := response.read(1024 * 1024):
                output.write(chunk)
        tmp.replace(dst)
    return dst


def point(row):
    try:
        lat, lon = float(row['lat']), float(row['long'])
    except (TypeError, ValueError):
        return None
    # Loose city extent catches malformed coordinates while retaining edge records.
    if not (math.isfinite(lat) and math.isfinite(lon) and -34.73 <= lat <= -34.49 and -58.56 <= lon <= -58.30):
        return None
    return [round(lat, 6), round(lon, 6)]


def compact_line(line, close=False):
    points = []
    for raw in line:
        lon, lat = raw[:2]
        if not (-59 < lon < -58 and -35 < lat < -34):
            raise ValueError(f'Unexpected basemap coordinates: {raw!r}')
        pt = [round(lon, 5), round(lat, 5)]
        if not points or points[-1] != pt:
            points.append(pt)
    if close and points and points[0] != points[-1]:
        points.append(points[0])
    return points


def geometry():
    boundary, streets = [], []
    for feature in json.loads(cache('perimetro.geojson').read_text(encoding='utf-8-sig'))['features']:
        g = feature['geometry']
        if g['type'] not in ('Polygon', 'MultiPolygon'):
            raise ValueError(f"Unexpected perimeter geometry: {g['type']}")
        polys = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
        for polygon in polys:
            rr = [r for ring in polygon if len(r := compact_line(ring, close=True)) >= 4]
            if rr:
                boundary.append(rr)
    for feature in json.loads(cache('calles.geojson').read_text(encoding='utf-8-sig'))['features']:
        g = feature['geometry']
        if not g:
            continue
        if g['type'] not in ('LineString', 'MultiLineString'):
            raise ValueError(f"Unexpected road geometry: {g['type']}")
        lines = g['coordinates'] if g['type'] == 'MultiLineString' else [g['coordinates']]
        streets.extend(y for line in lines if len(y := compact_line(line)) >= 2)
    if not boundary or not streets:
        raise ValueError('Empty basemap')
    dump(ROOT / 'data' / 'basemap.json', dict(boundary=boundary, streets=streets))
    print(f'Basemap: {len(boundary):,} polygons; {len(streets):,} street lines')


def trees():
    out = ROOT / 'data' / 'species'
    out.mkdir(parents=True, exist_ok=True)
    groups = collections.defaultdict(lambda: dict(parks=[], streets=[], labels=collections.Counter(), names=collections.Counter()))
    reasons = collections.Counter()
    inputs = (
        ('parks', 'arbolado_verdes.csv', 'nombre_cie', 'nombre_com'),
        ('streets', 'arbolado_lineal.csv', 'nombre_cientifico', None),
    )
    for layer, name, sfield, cfield in inputs:
        with cache(name).open(encoding='utf-8-sig', newline='') as f:
            for row in csv.DictReader(f):
                raw = ' '.join((row[sfield] or '').split())
                key = taxon(raw)
                if key in UNKNOWN:
                    reasons[layer, 'unknown'] += 1
                    continue
                p = point(row)
                if p is None:
                    reasons[layer, 'coordinate'] += 1
                    continue
                t = groups[key]
                canonical = raw if all(ord(c) < 128 for c in raw) else fold(raw[0]).upper() + fold(raw[1:])
                t['labels'][canonical] += 1
                common = ' '.join((row[cfield] or '').split()) if cfield else ''
                if taxon(common) not in UNKNOWN:
                    t['names'][common] += 1
                t[layer].append(p)
    catalog, used, files = [], set(), set()
    for key, t in sorted(groups.items()):
        slug = re.sub(r'[^a-z0-9]+', '-', key).strip('-') or 'taxon'
        base = slug
        seq = 2
        while slug in used:
            slug = f'{base}-{seq}'
            seq += 1
        used.add(slug)
        label = t['labels'].most_common(1)[0][0]
        common = [x[0] for x in t['names'].most_common()]
        item = dict(id=slug, name=common[0] if common else label, scientific=label, aliases=common[1:])
        for layer in ('parks', 'streets'):
            item[layer] = len(t[layer])
            if item[layer]:
                path = out / f'{slug}-{layer}.json'
                dump(path, t[layer])
                files.add(path)
        catalog.append(item)
    for old in out.glob('*.json'):
        if old not in files:
            old.unlink()
    catalog.sort(key=lambda x: (taxon(x['name']), x['id']))
    dump(ROOT / 'data' / 'catalog.json', catalog)
    print(f'Catalogue: {len(catalog):,} taxa, {len(files):,} files, exclusions: {dict(reasons)}')
    print(next(x for x in catalog if x['id'] == 'jacaranda-mimosifolia'))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--trees-only', action='store_true')
    args = parser.parse_args()
    trees()
    if not args.trees_only:
        geometry()
