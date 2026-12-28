#!/usr/bin/env python3
"""Build and register Kavarna from the local Bulgaria PBF and DEM tile."""
import json
import math
from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
PBF = Path('/Volumes/1T/geofabrik-europe/bulgaria-latest.osm.pbf')
DEM_DIR = Path('/Volumes/1T/mapphoto-dem-europe-feb')
EXPECTED_PBF = 181_124_223
SPAN = (0.18, 0.14)
PROXY = 'http://100.69.74.55:7890'
CITY = 'kavarna'


def run(cmd):
    print('  $ ' + ' '.join(map(str, cmd)), flush=True)
    subprocess.run(list(map(str, cmd)), check=True)


def read_place_node():
    osmium = '/opt/homebrew/bin/osmium'
    filtered = Path('/tmp/kavarna-place-nodes.osm.pbf')
    xml = Path('/tmp/kavarna-place-nodes.osm')
    run([osmium, 'tags-filter', PBF, 'n/place', '-o', filtered, '--overwrite'])
    run([osmium, 'cat', filtered, '-f', 'osm', '-o', xml, '--overwrite'])
    text = xml.read_text()
    for block in re.findall(r'<node\b[^>]*>.*?</node>', text, re.S):
        if 'name" v="Каварна"' not in block or 'name:en" v="Kavarna"' not in block:
            continue
        opening = re.search(r'<node\b[^>]*\bid="(\d+)"[^>]*\blat="([\d.-]+)"[^>]*\blon="([\d.-]+)"', block)
        if opening:
            return opening.group(1), float(opening.group(2)), float(opening.group(3))
    raise RuntimeError('Could not find PBF place node name=Каварна, name:en=Kavarna')


def bbox(lat, lng):
    return [lng-SPAN[0]/2, lat-SPAN[1]/2, lng+SPAN[0]/2, lat+SPAN[1]/2]


def build_contours(data_path, lat, lng, rdp_tol='0.0003', min_len_m='200'):
    box = bbox(lat, lng)
    tile = 'N43_00_E028_00'
    tif = DEM_DIR / f'{tile}.tif'
    if not tif.is_file():
        DEM_DIR.mkdir(parents=True, exist_ok=True)
        url = f'https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_{tile}_DEM/Copernicus_DSM_COG_10_{tile}_DEM.tif'
        run(['curl', '-fL', '--proxy', PROXY, '-o', tif, url])
    work = Path('/tmp/kavarna-dem-work')
    work.mkdir(parents=True, exist_ok=True)
    vrt, clipped = work / f'{CITY}.vrt', work / f'{CITY}-clip.tif'
    raw = work / f'{CITY}-raw.geojson'
    run(['gdalbuildvrt', '-overwrite', vrt, tif])
    run(['gdalwarp', '-overwrite', '-te', box[0]-.02, box[1]-.02, box[2]+.02, box[3]+.02,
         '-dstnodata', '-9999', vrt, clipped])
    run(['gdal_contour', '-a', 'elev', '-i', '20', '-snodata', '-9999', '-f', 'GeoJSON', clipped, raw])
    run([sys.executable, ROOT/'scripts/build_contours.py', '--id', CITY, '--in', raw,
         '--interval', '20', '--bbox', ','.join(map(str, box)), '--datafile', data_path,
         '--rdp-tol', rdp_tol, '--min-len-m', min_len_m, '--merge'])


def register(lat, lng):
    presets = ROOT/'lib/mapPhoto/presets.js'
    text = presets.read_text()
    imp = "import kavarna from './data/kavarna.js';"
    if imp not in text:
        lines = text.splitlines(keepends=True)
        last = max(i for i, line in enumerate(lines) if line.startswith('import ') and './data/' in line)
        text = ''.join(lines[:last+1]) + imp + '\n' + ''.join(lines[last+1:])
    if "id: 'kavarna'" not in text:
        coord = f'{lat:.4f}'
        lng_coord = f'{lng:.4f}'
        entry = f"""  {{
    id: 'kavarna',
    continent: 'Europe',
    country: 'Bulgaria',
    cityEn: 'KAVARNA',
    cityCn: '卡瓦尔纳',
    short: '卡瓦尔纳',
    subtitle: 'DOBRICH PROVINCE · BULGARIA',
    locationName: 'Kavarna',
    locationCn: '卡瓦尔纳',
    center: {{ lat: {coord}, lng: {lng_coord} }},
    pin: {{ lat: {coord}, lng: {lng_coord} }},
    skyColor: '#93A8B8',
    night: false,
    peak: null,
    waters: [],
    data: kavarna,
  }},
"""
        pos = text.index('\n];\n\nexport function getPreset') + 1
        text = text[:pos] + entry + text[pos:]
    presets.write_text(text)


def main():
    size = PBF.stat().st_size if PBF.is_file() else 0
    if not math.floor(EXPECTED_PBF*.9) <= size <= math.ceil(EXPECTED_PBF*1.1):
        print(f'PBF size check failed: {size:,} bytes; not extracting.', file=sys.stderr)
        return 2
    node, raw_lat, raw_lng = read_place_node()
    lat, lng = round(raw_lat, 4), round(raw_lng, 4)
    print(f'PBF size: {size:,}; node {node}: {raw_lat}, {raw_lng}; center={lat:.4f},{lng:.4f}')
    data = ROOT/'lib/mapPhoto/data/kavarna.js'
    run([sys.executable, ROOT/'scripts/extract_region.py', '--pbf', PBF, '--id', CITY,
         '--label', 'Kavarna', '--center', f'{lat:.4f},{lng:.4f}', '--span', f'{SPAN[0]},{SPAN[1]}',
         '--outdir', data.parent])
    build_contours(data, lat, lng)
    if data.stat().st_size > 3_000_000:
        print(f'Kavarna data {data.stat().st_size:,} bytes exceeds 3 MB; relaxing simplification.')
        run([sys.executable, ROOT/'scripts/extract_region.py', '--pbf', PBF, '--id', CITY,
             '--label', 'Kavarna', '--center', f'{lat:.4f},{lng:.4f}', '--span', f'{SPAN[0]},{SPAN[1]}',
             '--outdir', data.parent])
        build_contours(data, lat, lng, rdp_tol='0.0005', min_len_m='300')
    register(lat, lng)
    todo = ROOT/'scripts/presets-todo.md'
    batch = '2026-12-28 第282轮批次5：新增卡瓦尔纳（Kavarna），由 `scripts/build-kavarna-city.py` 生成。'
    todo_text = todo.read_text()
    if batch not in todo_text:
        todo.write_text(todo_text.rstrip() + '\n' + batch + '\n')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
