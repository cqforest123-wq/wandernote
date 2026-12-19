#!/usr/bin/env python3
"""Build and register Bologna Map Photo preset from local regional PBF."""
import json
import math
import os
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
PBF = Path('/Volumes/1T/geofabrik-europe/nord-est-latest.osm.pbf')
DEM_DIR = Path('/Volumes/1T/mapphoto-dem-europe-feb')
EXPECTED_PBF = 628_657_897
TOLERANCE = 0.10
LAT, LNG = 44.4938, 11.3426
SPAN = (0.16, 0.12)
PROXY = 'http://127.0.0.1:7890'
CITY = 'bologna'


def run(cmd):
    print('  $ ' + ' '.join(map(str, cmd)), flush=True)
    subprocess.run(list(map(str, cmd)), check=True)


def bbox():
    return [LNG-SPAN[0]/2, LAT-SPAN[1]/2, LNG+SPAN[0]/2, LAT+SPAN[1]/2]


def build_contours(data_path, profile):
    box = bbox()
    dem_dir = DEM_DIR
    dem_dir.mkdir(parents=True, exist_ok=True)
    tile = 'N44_00_E011_00'
    tif = dem_dir / f'{tile}.tif'
    if not tif.exists():
        url = f'https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_{tile}_DEM/Copernicus_DSM_COG_10_{tile}_DEM.tif'
        run(['curl', '-fL', '--proxy', PROXY, '-o', tif, url])
    work = dem_dir / 'work'
    work.mkdir(parents=True, exist_ok=True)
    vrt, clipped = work / f'{CITY}.vrt', work / f'{CITY}-clip.tif'
    raw = work / f'{CITY}-raw.geojson'
    run(['gdalbuildvrt', '-overwrite', vrt, tif])
    run(['gdalwarp', '-overwrite', '-te', box[0]-.02, box[1]-.02, box[2]+.02, box[3]+.02,
         '-dstnodata', '-9999', vrt, clipped])
    run(['gdal_contour', '-a', 'elev', '-i', '20', '-snodata', '-9999', '-f', 'GeoJSON', clipped, raw])
    tol, min_len = (0.0001, 50) if profile == 'hills' else (0.0003, 200)
    run([sys.executable, ROOT/'scripts/build_contours.py', '--id', CITY, '--in', raw,
         '--interval', '20', '--bbox', ','.join(map(str, box)), '--datafile', data_path,
         '--rdp-tol', str(tol), '--min-len-m', str(min_len), '--merge'])


def register():
    presets = ROOT/'lib/mapPhoto/presets.js'
    text = presets.read_text()
    if "import bologna from './data/bologna.js';" not in text:
        # 插入到最后一个 data import 行之后（不能用行长求和：文件头注释/空行会让偏移错位）
        all_lines = text.splitlines(keepends=True)
        last = max(i for i, l in enumerate(all_lines) if l.startswith('import ') and './data/' in l)
        offset = sum(map(len, all_lines[:last + 1]))
        text = text[:offset] + "import bologna from './data/bologna.js';\n" + text[offset:]
    if "id: 'bologna'" not in text:
        entry = '''  {
    id: 'bologna',
    continent: 'Europe',
    country: 'Italy',
    cityEn: 'BOLOGNA',
    cityCn: '博洛尼亚',
    short: '博洛尼亚',
    subtitle: 'ITALY · EUROPE',
    locationName: 'Piazza Maggiore',
    locationCn: '马焦雷广场',
    center: { lat: 44.4938, lng: 11.3426 },
    pin: { lat: 44.4938, lng: 11.3426 },
    skyColor: '#C1663E',
    night: false,
    peak: null,
    waters: [{ label: 'Reno River', relX: 0.11, relY: 0.45 }],
    data: bologna,
  },
'''
        pos = text.index('\n];\n\nexport function getPreset') + 1
        text = text[:pos] + entry + text[pos:]
    presets.write_text(text)


def main():
    size = PBF.stat().st_size if PBF.is_file() else 0
    low, high = math.floor(EXPECTED_PBF*(1-TOLERANCE)), math.ceil(EXPECTED_PBF*(1+TOLERANCE))
    if not low <= size <= high:
        print(f'PBF 大小校验失败：实际 {size:,}，预期 {EXPECTED_PBF:,} ±10%；未切块。', file=sys.stderr)
        return 2
    print(f'PBF 大小校验通过：{size:,} bytes。')
    data = ROOT/'lib/mapPhoto/data/bologna.js'
    run([sys.executable, ROOT/'scripts/extract_region.py', '--pbf', PBF, '--id', CITY,
         '--label', 'Bologna', '--center', f'{LAT},{LNG}', '--span', f'{SPAN[0]},{SPAN[1]}',
         '--outdir', data.parent])
    profile = 'hills'
    build_contours(data, profile)
    if data.stat().st_size > 3_000_000:
        print(f'等高线数据文件 {data.stat().st_size:,} bytes 超过 3 MB，改用 flat 档重跑。')
        # flat 重跑前重新切块，避免两套等高线叠加进同一文件
        run([sys.executable, ROOT/'scripts/extract_region.py', '--pbf', PBF, '--id', CITY,
             '--label', 'Bologna', '--center', f'{LAT},{LNG}', '--span', f'{SPAN[0]},{SPAN[1]}',
             '--outdir', data.parent])
        profile = 'flat'
        build_contours(data, profile)
    register()
    todo = ROOT/'scripts/presets-todo.md'
    todo_text = todo.read_text().replace('已生成 50 城。', '已生成 51 城。')
    batch = '2026-12-19 第86轮第5批：新增博洛尼亚（Bologna），由 `scripts/build-bologna-city.py` 从本地东北意大利 PBF 与 Copernicus DEM 生成并验证。'
    if batch not in todo_text:
        todo_text = todo_text.rstrip() + '\n\n' + batch + '\n'
    todo.write_text(todo_text)
    run([sys.executable, ROOT/'scripts/build-requested-regions.py', '--validate-only'])
    obj = json.loads(data.read_text()[len('export default '):].rstrip().rstrip(';'))
    roads = sum((f.get('properties') or {}).get('kind') in {'major', 'minor', 'coast'} for f in obj['features'])
    contours = sum((f.get('properties') or {}).get('kind') == 'contour' for f in obj['features'])
    print(f"REPORT bologna: bytes={data.stat().st_size} road_features={roads} contours={contours} profile={profile}")
    run(['/opt/homebrew/bin/gdalinfo', '-mm', DEM_DIR/'work/bologna-clip.tif'])
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
