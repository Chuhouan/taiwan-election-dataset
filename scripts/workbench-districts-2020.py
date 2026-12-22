"""Derive the 2020 regional seat geometry from date-matched official village polygons."""
import hashlib
import io
import json
from collections import defaultdict
from zipfile import ZipFile

import shapefile
from shapely import make_valid
from shapely.geometry import MultiPolygon, mapping, shape
from shapely.geometry.polygon import orient
from shapely.ops import unary_union

from archive import ROOT, SOURCE, rows, scope, zero


if __name__ == '__main__':
    archive = ROOT / '.scratch/history-boundaries/village-official.zip'
    tickets = SOURCE / '2020總統立委/區域立委/elctks.csv'
    expected = json.loads((ROOT / 'dist/districts-2024.json').read_bytes())['features']
    county_codes = {f['properties']['COUNTYCODE'] for f in expected}
    villages = defaultdict(set)
    for row in rows(tickets):
        region, county, district, town, village = scope(row)
        code = region + county
        if not (code in county_codes and zero(row[5]) and not zero(village)):
            continue
        villages[code + town + village[-3:]].add((code, district))
    assert len({district for groups in villages.values() for district in groups}) == 73
    grouped = defaultdict(list)
    mapped = set()
    inputs = {}
    with ZipFile(archive) as z:
        # The next published vintage aligns the voting codes in Fengshan and Sanmin.
        for vintage in ('1081121', '1091030'):
            suffix = vintage + '.shp'
            prefix = next(name[:-4] for name in z.namelist() if name.endswith(suffix) and 'VILLAGE' in name)
            dbf = z.read(prefix + '.dbf')
            shp = z.read(prefix + '.shp')
            inputs[vintage] = [hashlib.sha256(data).hexdigest() for data in (shp, dbf)]
            data = shapefile.Reader(shp=io.BytesIO(shp), dbf=io.BytesIO(dbf), encodingErrors='replace')
            for record in data.iterShapeRecords(fields=['VILLCODE']):
                code = record.record[0]
                if code.startswith(('64000120', '64000050')) != (vintage == '1091030'):
                    continue
                assignment = villages.get(code, set())
                if len(assignment) != 1:
                    continue
                geometry = make_valid(shape(record.shape.__geo_interface__))
                if geometry.is_empty:
                    continue
                grouped[next(iter(assignment))].append(geometry)
                mapped.add(code)
    assert len(grouped) == 73, (len(grouped), sorted({district for groups in villages.values() for district in groups} - grouped.keys()))
    assert mapped == villages.keys(), sorted(villages.keys() - mapped)
    features = []
    for (county, district), polygons in sorted(grouped.items()):
        geometry = unary_union(polygons).simplify(.00016, preserve_topology=True)
        if geometry.geom_type == 'Polygon':
            geometry = orient(geometry, sign=-1)
        elif geometry.geom_type == 'MultiPolygon':
            geometry = MultiPolygon([orient(p, sign=-1) for p in geometry.geoms])
        else:
            geometry = MultiPolygon([orient(p, sign=-1) for p in geometry.geoms if p.geom_type == 'Polygon'])
        assert geometry.is_valid and not geometry.is_empty, (county, district)
        features.append(dict(type='Feature', properties=dict(COUNTYCODE=county, district=district), geometry=mapping(geometry)))
    missing = set(villages) - mapped
    metadata = dict(
        boundaryVersion='1081121 + 1091030 for Fengshan and Sanmin', geometrySource='https://data.gov.tw/dataset/130549',
        license='政府資料開放授權條款第1版', shpAndDbfSHA256=inputs,
        assignmentSHA256=hashlib.sha256(tickets.read_bytes()).hexdigest(),
        mappedVillages=len(mapped), unmatchedCodes=sorted(missing),
    )
    (ROOT / 'public/workbench-districts-2020.json').write_text(json.dumps(dict(type='FeatureCollection', features=features, metadata=metadata), ensure_ascii=False, separators=(',', ':'))+'\n', 'utf8')
    print(len(features), 'districts;', len(mapped), 'village geometries;', len(missing), 'unmatched codes')
