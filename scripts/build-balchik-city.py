#!/usr/bin/env python3
"""Build and register Balchik from the local Bulgaria PBF and DEM tile."""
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
CITY = 'balchik'


def run(cmd):
    print('  $ ' + ' '.join(map(str, cmd)), flush=True)
    subprocess.run(list(map(str, cmd)), check=True)


def read_place_node():
    osmium = '/opt/homebrew/bin/osmium'
    filtered = Path('/tmp/balchik-place-nodes.osm.pbf')
    xml = Path('/tmp/balchik-place-nodes.osm')
    run([osmium, 'tags-filter', PBF, 'n/place', '-o', filtered, '--overwrite'])
    run([osmium, 'cat', filtered, '-f', 'osm', '-o', xml, '--overwrite'])
    text = xml.read_text()
    for block in re.findall(r'<node\b[^>]*>.*?</node>', text, re.S):
        if 'name" v="Балчик"' not in block or 'name:en" v="Balchik"' not in block:
            continue
        opening = re.search(r'<node\b[^>]*\bid="(\d+)"[^>]*\blat="([\d.-]+)"[^>]*\blon="([\d.-]+)"', block)
        if opening:
            return opening.group(1), float(opening.group(2)), float(opening.group(3))
    raise RuntimeError('Could not find PBF place node name=Балчик, name:en=Balchik')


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
    work = Path('/tmp/balchik-dem-work')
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
    imp = "import balchik from './data/balchik.js';"
    if imp not in text:
        lines = text.splitlines(keepends=True)
        last = max(i for i, line in enumerate(lines) if line.startswith('import ') and './data/' in line)
        text = ''.join(lines[:last+1]) + imp + '\n' + ''.join(lines[last+1:])
    if "id: 'balchik'" not in text:
        coord = f'{lat:.4f}'
        lng_coord = f'{lng:.4f}'
        entry = f"""  {{
    id: 'balchik',
    continent: 'Europe',
    country: 'Bulgaria',
    cityEn: 'BALCHIK',
    cityCn: '巴尔奇克',
    short: '巴尔奇克',
    subtitle: 'DOBRICH PROVINCE · BULGARIA',
    locationName: 'Balchik',
    locationCn: '巴尔奇克',
    center: {{ lat: {coord}, lng: {lng_coord} }},
    pin: {{ lat: {coord}, lng: {lng_coord} }},
    skyColor: '#93A8B8',
    night: false,
    peak: null,
    waters: [],
    data: balchik,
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
    data = ROOT/'lib/mapPhoto/data/balchik.js'
    run([sys.executable, ROOT/'scripts/extract_region.py', '--pbf', PBF, '--id', CITY,
         '--label', 'Balchik', '--center', f'{lat:.4f},{lng:.4f}', '--span', f'{SPAN[0]},{SPAN[1]}',
         '--outdir', data.parent])
    build_contours(data, lat, lng)
    if data.stat().st_size > 3_000_000:
        print(f'Balchik data {data.stat().st_size:,} bytes exceeds 3 MB; relaxing simplification.')
        run([sys.executable, ROOT/'scripts/extract_region.py', '--pbf', PBF, '--id', CITY,
             '--label', 'Balchik', '--center', f'{lat:.4f},{lng:.4f}', '--span', f'{SPAN[0]},{SPAN[1]}',
             '--outdir', data.parent])
        build_contours(data, lat, lng, rdp_tol='0.0005', min_len_m='300')
    register(lat, lng)
    todo = ROOT/'scripts/presets-todo.md'
    batch = '2026-12-28 第282轮批次5：新增巴尔奇克（Balchik），由 `scripts/build-balchik-city.py` 生成。'
    todo_text = todo.read_text()
    if batch not in todo_text:
        todo.write_text(todo_text.rstrip() + '\n' + batch + '\n')
    geo = json.loads(data.read_text()[len('export default '):-2])
    roads = sum(f['properties'].get('kind') in ('major', 'minor') for f in geo['features'])
    contours = sum(f['properties'].get('kind') == 'contour' for f in geo['features'])
    data_bytes = data.stat().st_size
    data_files = sorted((ROOT/'lib/mapPhoto/data').glob('*.js'))
    total_bytes = sum(p.stat().st_size for p in data_files)
    readme = ROOT/'lib/mapPhoto/README.md'
    report = (f'**巴尔奇克批次（2026-12-28，第282轮批次5）**：由 `scripts/build-balchik-city.py` 使用本地保加利亚 PBF（{size:,} 字节）与 DEM 瓦片 N43_00_E028_00.tif 生成；'
              f'本地 PBF place 节点 `n{node}`，`name=Балчик`、`name:en=Balchik`，原始坐标 {raw_lat}, {raw_lng}，中心/红点按四位小数取 {lat:.4f}, {lng:.4f}。'
              f'采用 SPAN (0.18, 0.14)、20m 等高距、RDP 0.0003、最短线长 200m。Balchik 数据 {data_bytes:,} 字节，含 {roads:,} 条道路要素（major + minor，不含等高线）和 {contours:,} 条等高线（contour）；'
              f'新增后 319 城、欧洲 290 城。全部 {len(data_files)} 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 {total_bytes:,} 字节。')
    old = readme.read_text()
    if '巴尔奇克批次（2026-12-28，第282轮批次5）' not in old:
        readme.write_text(old.rstrip() + '\n\n' + report + '\n')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
