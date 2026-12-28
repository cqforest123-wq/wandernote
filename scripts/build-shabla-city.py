#!/usr/bin/env python3
"""从本地保加利亚 PBF 与 DEM 构建并登记沙布拉地图照片预设。"""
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
CITY = 'shabla'


def run(cmd):
    print('  $ ' + ' '.join(map(str, cmd)), flush=True)
    return subprocess.run(list(map(str, cmd)), check=True, capture_output=True, text=True).stdout


def place_center():
    """Read Shabla's named place node from the local PBF; never use a guessed pin."""
    osmium = '/opt/homebrew/bin/osmium'
    out = run([osmium, 'tags-filter', PBF, 'n/name=Шабла', 'n/name:en=Shabla',
               '-o', '/tmp/shabla-place-nodes.osm.pbf', '--overwrite'])
    del out
    opl = run([osmium, 'cat', '/tmp/shabla-place-nodes.osm.pbf', '-f', 'opl'])
    matches = []
    for line in opl.splitlines():
        m = re.search(r'\bn(\d+).*?\bx([\d.-]+) y([\d.-]+)\b', line)
        if m and ('name=Шабла' in line or 'name:en=Shabla' in line):
            matches.append((m.group(1), float(m.group(3)), float(m.group(2))))
    if len(matches) != 1:
        raise RuntimeError(f'Expected one local Shabla place node, got {matches!r}')
    node, lat_raw, lng_raw = matches[0]
    print(f'PBF place node n{node}: raw lat={lat_raw}, lng={lng_raw}')
    return round(lat_raw, 4), round(lng_raw, 4), lat_raw, lng_raw


def bbox(lat, lng):
    return [lng-SPAN[0]/2, lat-SPAN[1]/2, lng+SPAN[0]/2, lat+SPAN[1]/2]


def build_contours(data_path, lat, lng, rdp_tol='0.0003', min_len_m='200'):
    box = bbox(lat, lng)
    DEM_DIR.mkdir(parents=True, exist_ok=True)
    tile = 'N43_00_E028_00'
    tif = DEM_DIR / f'{tile}.tif'
    if not tif.is_file():
        url = f'https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_{tile}_DEM/Copernicus_DSM_COG_10_{tile}_DEM.tif'
        run(['curl', '-fL', '--proxy', PROXY, '-o', tif, url])
    work = Path('/private/tmp/wandernote-mapphoto-dem-work') / CITY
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
    imp = "import shabla from './data/shabla.js';"
    if imp not in text:
        lines = text.splitlines(keepends=True)
        last = max(i for i, line in enumerate(lines) if line.startswith('import ') and './data/' in line)
        text = ''.join(lines[:last+1]) + imp + '\n' + ''.join(lines[last+1:])
    if "id: 'shabla'" not in text:
        entry = f"""  {{
    id: 'shabla',
    continent: 'Europe',
    country: 'Bulgaria',
    cityEn: 'SHABLA',
    cityCn: '沙布拉',
    short: '沙布拉',
    subtitle: 'DOBRICH PROVINCE · BULGARIA',
    locationName: 'Shabla',
    locationCn: '沙布拉',
    center: {{ lat: {lat:.4f}, lng: {lng:.4f} }},
    pin: {{ lat: {lat:.4f}, lng: {lng:.4f} }},
    skyColor: '#93A8B8',
    night: false,
    peak: null,
    waters: [],
    data: shabla,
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
    print(f'PBF size check passed: {size:,} bytes.')
    lat, lng, lat_raw, lng_raw = place_center()
    data = ROOT/'lib/mapPhoto/data/shabla.js'
    run([sys.executable, ROOT/'scripts/extract_region.py', '--pbf', PBF, '--id', CITY,
         '--label', 'Shabla', '--center', f'{lat},{lng}', '--span', f'{SPAN[0]},{SPAN[1]}',
         '--outdir', data.parent])
    build_contours(data, lat, lng)
    if data.stat().st_size > 3_000_000:
        print(f'Shabla data {data.stat().st_size:,} bytes exceeds 3 MB; retrying with wider simplification.')
        run([sys.executable, ROOT/'scripts/extract_region.py', '--pbf', PBF, '--id', CITY,
             '--label', 'Shabla', '--center', f'{lat},{lng}', '--span', f'{SPAN[0]},{SPAN[1]}',
             '--outdir', data.parent])
        build_contours(data, lat, lng, rdp_tol='0.0005', min_len_m='300')
    register(lat, lng)
    todo = ROOT/'scripts/presets-todo.md'
    batch = '2026-12-28 第282轮批次5：新增沙布拉（Shabla），由 `scripts/build-shabla-city.py` 生成。'
    todo_text = todo.read_text()
    if batch not in todo_text:
        todo.write_text(todo_text.rstrip() + '\n' + batch + '\n')
    print(f'PBF coordinate raw={lat_raw},{lng_raw}; rounded={lat:.4f},{lng:.4f}')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
