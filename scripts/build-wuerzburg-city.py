#!/usr/bin/env python3
"""从本地巴伐利亚 PBF 构建并登记维尔茨堡地图照片预设。"""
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
LAT, LNG = 49.7913, 9.9534
SPAN = (0.18, 0.14)
PROXY = 'http://127.0.0.1:7890'
CITY = 'wuerzburg'


def run(cmd):
    print('  $ ' + ' '.join(map(str, cmd)), flush=True)
    subprocess.run(list(map(str, cmd)), check=True)


def bbox():
    return [LNG-SPAN[0]/2, LAT-SPAN[1]/2, LNG+SPAN[0]/2, LAT+SPAN[1]/2]


def build_contours(data_path, interval, rdp_tol='0.0003', min_len_m='200'):
    box = bbox()
    DEM_DIR.mkdir(parents=True, exist_ok=True)
    tile = 'N49_00_E009_00'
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
    if "import wuerzburg from './data/wuerzburg.js';" not in text:
        lines = text.splitlines(keepends=True)
        last = max(i for i, line in enumerate(lines) if line.startswith('import ') and './data/' in line)
        offset = sum(map(len, lines[:last + 1]))
        text = text[:offset] + "import wuerzburg from './data/wuerzburg.js';\n" + text[offset:]
    if "id: 'wuerzburg'" not in text:
        entry = '''  {
    id: 'wuerzburg',
    continent: 'Europe',
    country: 'Germany',
    cityEn: 'WUERZBURG',
    cityCn: '维尔茨堡',
    short: '维尔茨堡',
    subtitle: 'GERMANY · EUROPE',
    locationName: 'Würzburg Old Town',
    locationCn: '维尔茨堡老城',
    center: { lat: 49.7913, lng: 9.9534 },
    pin: { lat: 49.7913, lng: 9.9534 },
    skyColor: '#88A99A',
    night: false,
    peak: null,
    waters: [],
    data: wuerzburg,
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
    data = ROOT/'lib/mapPhoto/data/wuerzburg.js'

    def extract_region():
        run([sys.executable, ROOT/'scripts/extract_region.py', '--pbf', PBF, '--id', CITY,
             '--label', 'Würzburg', '--center', f'{LAT},{LNG}', '--span', f'{SPAN[0]},{SPAN[1]}',
             '--outdir', data.parent])

    extract_region()
    # 维尔茨堡美因河谷坡地，20m 间隔用于控制线稿密度并保持约 1MB 数据规模。
    interval = 20
    build_contours(data, interval)
    if data.stat().st_size > 3_000_000:
        print(f'维尔茨堡等高线数据文件 {data.stat().st_size:,} bytes 超过 3 MB，按丘陵城市口径调整参数重跑。')
        extract_region()
        build_contours(data, interval, rdp_tol='0.0005', min_len_m='300')
    register()
    todo = ROOT/'scripts/presets-todo.md'
    todo_text = todo.read_text().replace('已生成 65 城。', '已生成 66 城。', 1)
    batch = '2026-12-21 第101轮第5批：新增维尔茨堡（Würzburg），由 `scripts/build-wuerzburg-city.py` 生成。'
    if batch not in todo_text:
        todo_text = todo_text.rstrip() + '\n' + batch + '\n'
    todo.write_text(todo_text)
    run([sys.executable, ROOT/'scripts/build-requested-regions.py', '--validate-only'])
    obj = json.loads(data.read_text()[len('export default '):].rstrip().rstrip(';'))
    roads = sum((f.get('properties') or {}).get('kind') in {'major', 'minor', 'coast'} for f in obj['features'])
    contours = sum((f.get('properties') or {}).get('kind') == 'contour' for f in obj['features'])
    print(f"REPORT wuerzburg: bytes={data.stat().st_size} road_features={roads} contours={contours} interval={interval}m")
    run(['/opt/homebrew/bin/gdalinfo', '-mm', DEM_DIR/'work/wuerzburg-clip.tif'])
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
