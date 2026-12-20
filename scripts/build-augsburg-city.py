#!/usr/bin/env python3
"""从本地巴伐利亚 PBF 构建并登记奥格斯堡地图照片预设。"""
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
LAT, LNG = 48.3690, 10.8983
SPAN = (0.18, 0.14)
PROXY = 'http://127.0.0.1:7890'
CITY = 'augsburg'


def run(cmd):
    print('  $ ' + ' '.join(map(str, cmd)), flush=True)
    subprocess.run(list(map(str, cmd)), check=True)


def bbox():
    return [LNG-SPAN[0]/2, LAT-SPAN[1]/2, LNG+SPAN[0]/2, LAT+SPAN[1]/2]


def build_contours(data_path, interval, rdp_tol='0.0003', min_len_m='200'):
    box = bbox()
    DEM_DIR.mkdir(parents=True, exist_ok=True)
    tile = 'N48_00_E010_00'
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
    if "import augsburg from './data/augsburg.js';" not in text:
        lines = text.splitlines(keepends=True)
        last = max(i for i, line in enumerate(lines) if line.startswith('import ') and './data/' in line)
        offset = sum(map(len, lines[:last + 1]))
        text = text[:offset] + "import augsburg from './data/augsburg.js';\n" + text[offset:]
    if "id: 'augsburg'" not in text:
        entry = '''  {
    id: 'augsburg',
    continent: 'Europe',
    country: 'Germany',
    cityEn: 'AUGSBURG',
    cityCn: '奥格斯堡',
    short: '奥格斯堡',
    subtitle: 'GERMANY · EUROPE',
    locationName: 'Augsburg Town Hall',
    locationCn: '奥格斯堡市政厅',
    center: { lat: 48.3690, lng: 10.8983 },
    pin: { lat: 48.3690, lng: 10.8983 },
    skyColor: '#A77B91',
    night: false,
    peak: null,
    waters: [],
    data: augsburg,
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
    data = ROOT/'lib/mapPhoto/data/augsburg.js'

    def extract_region():
        run([sys.executable, ROOT/'scripts/extract_region.py', '--pbf', PBF, '--id', CITY,
             '--label', 'Augsburg', '--center', f'{LAT},{LNG}', '--span', f'{SPAN[0]},{SPAN[1]}',
             '--outdir', data.parent])

    extract_region()
    # 奥格斯堡周边地势平缓，20m 间隔用于控制线稿密度并保持约 1MB 数据规模。
    interval = 20
    build_contours(data, interval)
    if data.stat().st_size > 3_000_000:
        print(f'奥格斯堡等高线数据文件 {data.stat().st_size:,} bytes 超过 3 MB，按丘陵城市口径调整参数重跑。')
        extract_region()
        build_contours(data, interval, rdp_tol='0.0005', min_len_m='300')
    register()
    todo = ROOT/'scripts/presets-todo.md'
    todo_text = todo.read_text().replace('已生成 64 城。', '已生成 65 城。', 1)
    batch = '2026-12-21 第100轮第5批：新增奥格斯堡（Augsburg），由 `scripts/build-augsburg-city.py` 生成。'
    if batch not in todo_text:
        todo_text = todo_text.rstrip() + '\n' + batch + '\n'
    todo.write_text(todo_text)
    run([sys.executable, ROOT/'scripts/build-requested-regions.py', '--validate-only'])
    obj = json.loads(data.read_text()[len('export default '):].rstrip().rstrip(';'))
    roads = sum((f.get('properties') or {}).get('kind') in {'major', 'minor', 'coast'} for f in obj['features'])
    contours = sum((f.get('properties') or {}).get('kind') == 'contour' for f in obj['features'])
    print(f"REPORT augsburg: bytes={data.stat().st_size} road_features={roads} contours={contours} interval={interval}m")
    run(['/opt/homebrew/bin/gdalinfo', '-mm', DEM_DIR/'work/augsburg-clip.tif'])
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
