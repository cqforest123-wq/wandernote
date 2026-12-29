#!/usr/bin/env python3
"""Build and register Sinemorets from the local Bulgaria PBF and DEM tile(s)."""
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
CITY = 'sinemorets'
TILES = ['N42_00_E027_00', 'N42_00_E028_00']
REF = (42.061, 27.978)


def run(cmd):
    print('  $ ' + ' '.join(map(str, cmd)), flush=True)
    subprocess.run(list(map(str, cmd)), check=True)


def read_place_node():
    osmium = '/opt/homebrew/bin/osmium'
    filtered = Path('/tmp/sinemorets-place-nodes.osm.pbf')
    xml = Path('/tmp/sinemorets-place-nodes.osm')
    run([osmium, 'tags-filter', PBF, 'n/place', '-o', filtered, '--overwrite'])
    run([osmium, 'cat', filtered, '-f', 'osm', '-o', xml, '--overwrite'])
    text = xml.read_text()
    cands = []
    for block in re.findall(r'<node\b[^>]*>.*?</node>', text, re.S):
        m = re.search(r'k="place" v="(town|village|city|hamlet)"', block)
        if not m or 'k="name" v="Синеморец"' not in block or 'k="name:en" v="Sinemorets"' not in block:
            continue
        opening = re.search(r'<node\b[^>]*\bid="(\d+)"[^>]*\blat="([\d.-]+)"[^>]*\blon="([\d.-]+)"', block)
        if opening:
            cands.append((opening.group(1), m.group(1), float(opening.group(2)), float(opening.group(3))))
    if not cands:
        raise RuntimeError('Could not find local PBF place node name=Синеморец, name:en=Sinemorets')
    cands.sort(key=lambda c: (c[2]-REF[0])**2 + (c[3]-REF[1])**2)
    best = cands[0]
    if abs(best[2]-REF[0]) > 0.05 or abs(best[3]-REF[1]) > 0.05:
        raise RuntimeError(f'Nearest place node {best} too far from reference {REF}')
    return best


def bbox(lat, lng):
    return [lng-SPAN[0]/2, lat-SPAN[1]/2, lng+SPAN[0]/2, lat+SPAN[1]/2]


def build_contours(data_path, lat, lng, rdp_tol='0.0003', min_len_m='200'):
    box = bbox(lat, lng)
    tifs = []
    for t in TILES:
        tif = DEM_DIR / (t + '.tif')
        if not tif.is_file():
            raise FileNotFoundError(f'Expected local DEM tile: {{tif}}')
        tifs.append(tif)
    work = Path('/tmp/sinemorets-dem-work')
    work.mkdir(parents=True, exist_ok=True)
    vrt, clipped = work / 'sinemorets.vrt', work / 'sinemorets-clip.tif'
    raw = work / 'sinemorets-raw.geojson'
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
    imp = "import sinemorets from './data/sinemorets.js';"
    if imp not in text:
        lines = text.splitlines(keepends=True)
        last = max(i for i, line in enumerate(lines) if line.startswith('import ') and './data/' in line)
        text = ''.join(lines[:last+1]) + imp + '\n' + ''.join(lines[last+1:])
    if "id: 'sinemorets'" not in text:
        entry = f"""  {{
    id: 'sinemorets',
    continent: 'Europe',
    country: 'Bulgaria',
    cityEn: 'SINEMORETS',
    cityCn: '锡内莫雷茨',
    short: '锡内莫雷茨',
    subtitle: 'BURGAS PROVINCE · BULGARIA',
    locationName: 'Sinemorets',
    locationCn: '锡内莫雷茨',
    center: {{ lat: {lat:.4f}, lng: {lng:.4f} }},
    pin: {{ lat: {lat:.4f}, lng: {lng:.4f} }},
    skyColor: '#93A8B8',
    night: false,
    peak: null,
    waters: [],
    data: sinemorets,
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
    node, ptype, raw_lat, raw_lng = read_place_node()
    lat, lng = round(raw_lat, 4), round(raw_lng, 4)
    print(f'PBF size: {size:,}; node {node} place={ptype}: {raw_lat}, {raw_lng}; center={lat:.4f},{lng:.4f}')
    data = ROOT/'lib/mapPhoto/data/sinemorets.js'
    run([sys.executable, ROOT/'scripts/extract_region.py', '--pbf', PBF, '--id', CITY,
         '--label', 'Sinemorets', '--center', f'{lat:.4f},{lng:.4f}', '--span', f'{SPAN[0]},{SPAN[1]}',
         '--outdir', data.parent])
    rdp_tol, min_len_m = '0.0003', '200'
    build_contours(data, lat, lng, rdp_tol, min_len_m)
    for next_rdp_tol, next_min_len_m in [('0.0005', '300'), ('0.0008', '400'), ('0.001', '500'), ('0.0015', '700')]:
        if data.stat().st_size <= 3_000_000:
            break
        rdp_tol, min_len_m = next_rdp_tol, next_min_len_m
        print(f'Sinemorets data {data.stat().st_size:,} bytes exceeds 3 MB; retrying with RDP {rdp_tol}, minimum {min_len_m}m.')
        run([sys.executable, ROOT/'scripts/extract_region.py', '--pbf', PBF, '--id', CITY,
             '--label', 'Sinemorets', '--center', f'{lat:.4f},{lng:.4f}', '--span', f'{SPAN[0]},{SPAN[1]}',
             '--outdir', data.parent])
        build_contours(data, lat, lng, rdp_tol, min_len_m)
    register(lat, lng)
    geo = json.loads(data.read_text()[len('export default '):-2])
    roads = sum(f['properties'].get('kind') in ('major', 'minor') for f in geo['features'])
    contours = sum(f['properties'].get('kind') == 'contour' for f in geo['features'])
    data_bytes = data.stat().st_size
    data_files = sorted((ROOT/'lib/mapPhoto/data').glob('*.js'))
    total_bytes = sum(p.stat().st_size for p in data_files)
    readme = ROOT/'lib/mapPhoto/README.md'
    tiles_str = '、'.join(t + '.tif' for t in TILES)
    report = (f'**锡内莫雷茨批次（2026-12-29，第284轮批次5）**：由 `scripts/build-sinemorets-city.py` 使用本地保加利亚 PBF（{size:,} 字节）与 DEM 瓦片 {tiles_str} 生成；'
              f'本地 PBF place={ptype} 节点 `n{node}`，`name=Синеморец`、`name:en=Sinemorets`，原始坐标 {raw_lat}, {raw_lng}，中心/红点按四位小数取 {lat:.4f}, {lng:.4f}。'
              f'采用 SPAN (0.18, 0.14)、20m 等高距、RDP {rdp_tol}、最短线长 {min_len_m}m。Sinemorets 数据 {data_bytes:,} 字节，含 {roads:,} 条道路要素（major + minor，不含等高线）和 {contours:,} 条等高线（contour）；'
              f'新增后 330 城、欧洲 301 城。全部 {len(data_files)} 个 `lib/mapPhoto/data/*.js` 文件按文件字节数实测求和为 {total_bytes:,} 字节。')
    old = readme.read_text()
    if '锡内莫雷茨批次（2026-12-29，第284轮批次5）' not in old:
        readme.write_text(old.rstrip() + '\n\n' + report + '\n')
    todo = ROOT/'scripts/presets-todo.md'
    batch = '2026-12-29 第284轮批次5：新增锡内莫雷茨（Sinemorets），由 `scripts/build-sinemorets-city.py` 生成。'
    todo_text = todo.read_text()
    if batch not in todo_text:
        todo.write_text(todo_text.rstrip() + '\n' + batch + '\n')
    print(json.dumps(dict(id='sinemorets', node=node, place=ptype, raw=[raw_lat, raw_lng], center=[lat, lng], roads=roads, contours=contours, data_bytes=data_bytes, total_bytes=total_bytes, files=len(data_files), rdp=rdp_tol, min_len=min_len_m)))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
