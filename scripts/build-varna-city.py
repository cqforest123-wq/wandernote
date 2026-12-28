#!/usr/bin/env python3
"""Build and register Varna from the local Bulgaria PBF and DEM tiles."""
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
CITY = 'varna'


def run(cmd):
    print('  $ ' + ' '.join(map(str, cmd)), flush=True)
    subprocess.run(list(map(str, cmd)), check=True)


def read_place_node():
    osmium = '/opt/homebrew/bin/osmium'
    filtered = Path('/tmp/varna-place-nodes.osm.pbf')
    xml = Path('/tmp/varna-place-nodes.osm')
    run([osmium, 'tags-filter', PBF, 'n/place', '-o', filtered, '--overwrite'])
    run([osmium, 'cat', filtered, '-f', 'osm', '-o', xml, '--overwrite'])
    text = xml.read_text()
    for block in re.findall(r'<node\b[^>]*>.*?</node>', text, re.S):
        if 'k="place" v="city"' not in block or 'k="name" v="Варна"' not in block or 'k="name:en" v="Varna"' not in block:
            continue
        opening = re.search(r'<node\b[^>]*\bid="(\d+)"[^>]*\blat="([\d.-]+)"[^>]*\blon="([\d.-]+)"', block)
        if opening:
            return opening.group(1), float(opening.group(2)), float(opening.group(3))
    raise RuntimeError('Could not find local PBF place=city node name=Варна, name:en=Varna')


def bbox(lat, lng):
    return [lng-SPAN[0]/2, lat-SPAN[1]/2, lng+SPAN[0]/2, lat+SPAN[1]/2]


def build_contours(data_path, lat, lng, rdp_tol='0.0003', min_len_m='200'):
    box = bbox(lat, lng)
    DEM_DIR.mkdir(parents=True, exist_ok=True)
    tiles = ['N43_00_E027_00', 'N43_00_E028_00']
    tifs = []
    for tile in tiles:
        tif = DEM_DIR / f'{tile}.tif'
        if not tif.is_file():
            url = f'https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_{tile}_DEM/Copernicus_DSM_COG_10_{tile}_DEM.tif'
            run(['curl', '-fL', '--proxy', PROXY, '-o', tif, url])
        tifs.append(tif)
    work = Path('/tmp/varna-dem-work')
    work.mkdir(parents=True, exist_ok=True)
    vrt, clipped = work / f'{CITY}.vrt', work / f'{CITY}-clip.tif'
    raw = work / f'{CITY}-raw.geojson'
    run(['gdalbuildvrt', '-overwrite', vrt, *tifs])
    run(['gdalwarp', '-overwrite', '-te', box[0]-.02, box[1]-.02, box[2]+.02, box[3]+.02,
         '-dstnodata', '-9999', vrt, clipped])
    run(['gdal_contour', '-a', 'elev', '-i', '20', '-snodata', '-9999', '-f', 'GeoJSON', clipped, raw])
    run([sys.executable, ROOT/'scripts/build_contours.py', '--id', CITY, '--in', raw,
         '--interval', '20', '--bbox', ','.join(map(str, box)), '--datafile', data_path,
         '--rdp-tol', rdp_tol, '--min-len-m', min_len_m, '--merge'])


def register(lat, lng):
    presets = ROOT/'lib/mapPhoto/presets.js'
    text = presets.read_text()
    imp = "import varna from './data/varna.js';"
    if imp not in text:
        lines = text.splitlines(keepends=True)
        last = max(i for i, line in enumerate(lines) if line.startswith('import ') and './data/' in line)
        text = ''.join(lines[:last+1]) + imp + '\n' + ''.join(lines[last+1:])
    if "id: 'varna'" not in text:
        entry = f"""  {{
    id: 'varna',
    continent: 'Europe',
    country: 'Bulgaria',
    cityEn: 'VARNA',
    cityCn: '瓦尔纳',
    short: '瓦尔纳',
    subtitle: 'VARNA PROVINCE · BULGARIA',
    locationName: 'Varna',
    locationCn: '瓦尔纳',
    center: {{ lat: {lat:.4f}, lng: {lng:.4f} }},
    pin: {{ lat: {lat:.4f}, lng: {lng:.4f} }},
    skyColor: '#93A8B8',
    night: false,
    peak: null,
    waters: [],
    data: varna,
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
    data = ROOT/'lib/mapPhoto/data/varna.js'
    run([sys.executable, ROOT/'scripts/extract_region.py', '--pbf', PBF, '--id', CITY,
         '--label', 'Varna', '--center', f'{lat:.4f},{lng:.4f}', '--span', f'{SPAN[0]},{SPAN[1]}',
         '--outdir', data.parent])
    rdp_tol, min_len_m = '0.0003', '200'
    build_contours(data, lat, lng, rdp_tol, min_len_m)
    # Dense city fallback: progressively relax simplification until under 3 MB.
    for rdp_tol, min_len_m in [('0.0005', '300'), ('0.0008', '400'), ('0.001', '500'), ('0.0015', '700')]:
        if data.stat().st_size <= 3_000_000:
            break
        print(f'Varna data {data.stat().st_size:,} bytes exceeds 3 MB; retrying with RDP {rdp_tol}, minimum {min_len_m}m.')
        run([sys.executable, ROOT/'scripts/extract_region.py', '--pbf', PBF, '--id', CITY,
             '--label', 'Varna', '--center', f'{lat:.4f},{lng:.4f}', '--span', f'{SPAN[0]},{SPAN[1]}',
             '--outdir', data.parent])
        build_contours(data, lat, lng, rdp_tol, min_len_m)
    register(lat, lng)
    todo = ROOT/'scripts/presets-todo.md'
    batch = '2026-12-28 第282轮批次5：新增瓦尔纳（Varna），由 `scripts/build-varna-city.py` 生成。'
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
    report = (f'**瓦尔纳批次（2026-12-28，第282轮批次5）**：由 `scripts/build-varna-city.py` 使用本地保加利亚 PBF（{size:,} 字节）与 DEM 瓦片 N43_00_E027_00.tif、N43_00_E028_00.tif 生成；'
              f'本地 PBF place=city 节点 `n{node}`，`name=Варна`、`name:en=Varna`，原始坐标 {raw_lat}, {raw_lng}，中心/红点按四位小数取 {lat:.4f}, {lng:.4f}。'
              f'采用 SPAN (0.18, 0.14)、20m 等高距、RDP {rdp_tol}、最短线长 {min_len_m}m。Varna 数据 {data_bytes:,} 字节，含 {roads:,} 条道路要素（major + minor，不含等高线）和 {contours:,} 条等高线（contour）；'
              f'新增后 320 城、欧洲 291 城。全部 {len(data_files)} 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 {total_bytes:,} 字节。')
    old = readme.read_text()
    if '瓦尔纳批次（2026-12-28，第282轮批次5）' not in old:
        readme.write_text(old.rstrip() + '\n\n' + report + '\n')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
