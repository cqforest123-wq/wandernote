#!/usr/bin/env python3
"""从本地巴伐利亚 PBF 构建并登记纽伦堡地图照片预设。"""
import json
import math
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
PBF = Path('/Volumes/1T/geofabrik-europe/bayern-latest.osm.pbf')
DEM_DIR = Path('/Volumes/1T/mapphoto-dem-europe-feb')
EXPECTED_PBF = 860_727_646
TOLERANCE = 0.10
LAT, LNG = 49.4521, 11.0767
SPAN = (0.18, 0.14)
PROXY = 'http://127.0.0.1:7890'
CITY = 'nuremberg'


def run(cmd):
    print('  $ ' + ' '.join(map(str, cmd)), flush=True)
    subprocess.run(list(map(str, cmd)), check=True)


def bbox():
    return [LNG-SPAN[0]/2, LAT-SPAN[1]/2, LNG+SPAN[0]/2, LAT+SPAN[1]/2]


def build_contours(data_path, interval, rdp_tol='0.0003', min_len_m='200'):
    box = bbox()
    DEM_DIR.mkdir(parents=True, exist_ok=True)
    tile = 'N49_00_E011_00'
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
    run(['gdal_contour', '-a', 'elev', '-i', str(interval), '-snodata', '-9999', '-f', 'GeoJSON', clipped, raw])
    run([sys.executable, ROOT/'scripts/build_contours.py', '--id', CITY, '--in', raw,
         '--interval', str(interval), '--bbox', ','.join(map(str, box)), '--datafile', data_path,
         '--rdp-tol', rdp_tol, '--min-len-m', min_len_m, '--merge'])


def register():
    presets = ROOT/'lib/mapPhoto/presets.js'
    text = presets.read_text()
    if "import nuremberg from './data/nuremberg.js';" not in text:
        lines = text.splitlines(keepends=True)
        last = max(i for i, line in enumerate(lines) if line.startswith('import ') and './data/' in line)
        offset = sum(map(len, lines[:last + 1]))
        text = text[:offset] + "import nuremberg from './data/nuremberg.js';\n" + text[offset:]
    if "id: 'nuremberg'" not in text:
        entry = '''  {
    id: 'nuremberg',
    continent: 'Europe',
    country: 'Germany',
    cityEn: 'NUREMBERG',
    cityCn: '纽伦堡',
    short: '纽伦堡',
    subtitle: 'GERMANY · EUROPE',
    locationName: 'Nuremberg Castle',
    locationCn: '纽伦堡城堡',
    center: { lat: 49.4521, lng: 11.0767 },
    pin: { lat: 49.4521, lng: 11.0767 },
    skyColor: '#718A8C',
    night: false,
    peak: null,
    waters: [],
    data: nuremberg,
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
    data = ROOT/'lib/mapPhoto/data/nuremberg.js'

    def extract_region():
        run([sys.executable, ROOT/'scripts/extract_region.py', '--pbf', PBF, '--id', CITY,
             '--label', 'Nuremberg', '--center', f'{LAT},{LNG}', '--span', f'{SPAN[0]},{SPAN[1]}',
             '--outdir', data.parent])

    extract_region()
    # 纽伦堡周边为丘陵地形，先用 20m 等高距；超大时再按流程调整参数。
    interval = 20
    build_contours(data, interval)
    if data.stat().st_size > 3_000_000:
        print(f'纽伦堡等高线数据文件 {data.stat().st_size:,} bytes 超过 3 MB，按丘陵城市口径调整参数重跑。')
        extract_region()
        build_contours(data, interval, rdp_tol='0.0005', min_len_m='300')
    register()
    todo = ROOT/'scripts/presets-todo.md'
    todo_text = todo.read_text().replace('已生成 63 城。', '已生成 64 城。', 1)
    batch = '2026-12-21 第99轮第5批：新增纽伦堡（Nuremberg），由 `scripts/build-nuremberg-city.py` 生成。'
    if batch not in todo_text:
        todo_text = todo_text.rstrip() + '\n' + batch + '\n'
    todo.write_text(todo_text)
    run([sys.executable, ROOT/'scripts/build-requested-regions.py', '--validate-only'])
    obj = json.loads(data.read_text()[len('export default '):].rstrip().rstrip(';'))
    roads = sum((f.get('properties') or {}).get('kind') in {'major', 'minor', 'coast'} for f in obj['features'])
    contours = sum((f.get('properties') or {}).get('kind') == 'contour' for f in obj['features'])
    print(f"REPORT nuremberg: bytes={data.stat().st_size} road_features={roads} contours={contours} interval={interval}m")
    run(['/opt/homebrew/bin/gdalinfo', '-mm', DEM_DIR/'work/nuremberg-clip.tif'])
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
