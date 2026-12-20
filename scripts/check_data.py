"""Smoke-test the generated files and the Jacarandá join regression."""
import json
from pathlib import Path

root = Path(__file__).resolve().parents[1] / 'data'
items = json.loads((root / 'catalog.json').read_text(encoding='utf-8'))
assert len({x['id'] for x in items}) == len(items)
for entry in items:
    for layer in ('parks', 'streets'):
        count = entry[layer]
        path = root / 'species' / f"{entry['id']}-{layer}.json"
        assert path.is_file() == bool(count), path
        if count:
            points = json.loads(path.read_text(encoding='utf-8'))
            assert len(points) == count, path
            assert all(-34.73 <= lat <= -34.49 and -58.56 <= lon <= -58.30 for lat, lon in points), path

jacaranda = next(x for x in items if x['id'] == 'jacaranda-mimosifolia')
assert (jacaranda['parks'], jacaranda['streets']) == (3255, 13003), jacaranda
basemap = json.loads((root / 'basemap.json').read_text(encoding='utf-8'))
assert basemap['boundary'] and len(basemap['streets']) > 30_000
assert all(r[0] == r[-1] for p in basemap['boundary'] for r in p)
print(f"{len(items)} taxones; jacarandá: {jacaranda['parks'] + jacaranda['streets']} registros; cartografía OK")
