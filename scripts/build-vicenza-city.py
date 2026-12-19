#!/usr/bin/env python3
"""Build and register Vicenza Map Photo preset from local regional PBF."""
import json
import math
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
PBF = Path('/Volumes/1T/geofabrik-europe/nord-est-latest.osm.pbf')
DEM_DIR = Path('/Volumes/1T/mapphoto-dem-europe-feb')
EXPECTED_PBF = 628_657_897
TOLERANCE = 0.10
LAT, LNG = 45.5455, 11.5354
SPAN = (0.16, 0.12)
PROXY = 'http://127.0.0.1:7890'
CITY = 'vicenza'


def run(cmd):
    print('  $ ' + ' '.join(map(str, cmd)), flush=True)
    subprocess.run(list(map(str, cmd)), check=True)


def bbox():
    return [LNG-SPAN[0]/2, LAT-SPAN[1]/2, LNG+SPAN[0]/2, LAT+SPAN[1]/2]


def build_contours(data_path, profile):
    box = bbox()
    DEM_DIR.mkdir(parents=True, exist_ok=True)
    tile = 'N45_00_E011_00'
    tif = DEM_DIR / f'{tile}.tif'
    if not tif.exists():
        url = f'https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_{tile}_DEM/Copernicus_DSM_COG_10_{tile}_DEM.tif'
        run(['curl', '-fL', '--proxy', PROXY, '-o', tif, url])
    work = DEM_DIR / 'work'
    work.mkdir(parents=True, exist_ok=True)
    vrt, clipped = work / f'{CITY}.vrt', work / f'{CITY}-clip.tif'
    raw = work / f'{CITY}-raw.geojson'
    run(['gdalbuildvrt', '-overwrite', vrt, tif])
    run(['gdalwarp', '-overwrite', '-te', box[0]-.02, box[1]-.02, box[2]+.02, box[3]+.02,
         '-dstnodata', '-9999', vrt, clipped])
    interval = 50 if profile == 'hills-50m' else 20
    run(['gdal_contour', '-a', 'elev', '-i', str(interval), '-snodata', '-9999', '-f', 'GeoJSON', clipped, raw])
    run([sys.executable, ROOT/'scripts/build_contours.py', '--id', CITY, '--in', raw,
         '--interval', str(interval), '--bbox', ','.join(map(str, box)), '--datafile', data_path,
         '--rdp-tol', '0.0003', '--min-len-m', '200', '--merge'])


def register():
    presets = ROOT/'lib/mapPhoto/presets.js'
    text = presets.read_text()
    if "import vicenza from './data/vicenza.js';" not in text:
        lines = text.splitlines(keepends=True)
        last = max(i for i, line in enumerate(lines) if line.startswith('import ') and './data/' in line)
        offset = sum(map(len, lines[:last + 1]))
        text = text[:offset] + "import vicenza from './data/vicenza.js';\n" + text[offset:]
    if "id: 'vicenza'" not in text:
        entry = '''  {
    id: 'vicenza',
    continent: 'Europe',
    country: 'Italy',
    cityEn: 'VICENZA',
    cityCn: '维琴察',
    short: '维琴察',
    subtitle: 'ITALY · EUROPE',
    locationName: 'Piazza dei Signori',
    locationCn: '领主广场',
    center: { lat: 45.5455, lng: 11.5354 },
    pin: { lat: 45.5455, lng: 11.5354 },
    skyColor: '#C08552',
    night: false,
    peak: null,
    waters: [{ label: 'Bacchiglione River', relX: 0.42, relY: 0.62 }],
    data: vicenza,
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
    data = ROOT/'lib/mapPhoto/data/vicenza.js'
    def extract_region():
        run([sys.executable, ROOT/'scripts/extract_region.py', '--pbf', PBF, '--id', CITY,
             '--label', 'Vicenza', '--center', f'{LAT},{LNG}', '--span', f'{SPAN[0]},{SPAN[1]}',
             '--outdir', data.parent])
    extract_region()
    profile = 'hills'
    build_contours(data, profile)
    if data.stat().st_size > 3_000_000:
        print(f'等高线数据文件 {data.stat().st_size:,} bytes 超过 3 MB，改用 50m 丘陵档重跑。')
        # 重跑前重新切块，避免两套等高线叠加进同一文件
        extract_region()
        profile = 'hills-50m'
        build_contours(data, profile)
    register()
    todo = ROOT/'scripts/presets-todo.md'
    todo_text = todo.read_text().replace('已生成 53 城。', '已生成 54 城。')
    batch = '2026-12-20 第89轮第5批：新增维琴察（Vicenza），由 `scripts/build-vicenza-city.py` 生成。'
    if batch not in todo_text:
        todo_text = todo_text.rstrip() + '\n\n' + batch + '\n'
    todo.write_text(todo_text)
    run([sys.executable, ROOT/'scripts/build-requested-regions.py', '--validate-only'])
    obj = json.loads(data.read_text()[len('export default '):].rstrip().rstrip(';'))
    roads = sum((f.get('properties') or {}).get('kind') in {'major', 'minor', 'coast'} for f in obj['features'])
    contours = sum((f.get('properties') or {}).get('kind') == 'contour' for f in obj['features'])
    print(f"REPORT vicenza: bytes={data.stat().st_size} road_features={roads} contours={contours} profile={profile}")
    run(['/opt/homebrew/bin/gdalinfo', '-mm', DEM_DIR/'work/vicenza-clip.tif'])
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
