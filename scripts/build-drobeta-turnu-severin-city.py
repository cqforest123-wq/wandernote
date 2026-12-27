#!/usr/bin/env python3
"""从本地罗马尼亚 PBF 与 DEM 构建并登记德罗贝塔-塞维林地图照片预设。"""
import math
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
PBF = Path('/Volumes/1T/geofabrik-europe/romania-latest.osm.pbf')
DEM_DIR = Path('/Volumes/1T/mapphoto-dem-europe-feb')
EXPECTED_PBF = 336_641_325
LAT, LNG = 44.6258, 22.6532
SPAN = (0.18, 0.14)
PROXY = 'http://100.69.74.55:7890'
CITY = 'drobeta-turnu-severin'


def run(cmd):
    print('  $ ' + ' '.join(map(str, cmd)), flush=True)
    subprocess.run(list(map(str, cmd)), check=True)


def bbox():
    return [LNG-SPAN[0]/2, LAT-SPAN[1]/2, LNG+SPAN[0]/2, LAT+SPAN[1]/2]


def build_contours(data_path, rdp_tol='0.0003', min_len_m='200'):
    box = bbox()
    DEM_DIR.mkdir(parents=True, exist_ok=True)
    tiles = ['N44_00_E022_00']
    tifs = []
    for tile in tiles:
        tif = DEM_DIR / f'{tile}.tif'
        if not tif.is_file():
            url = f'https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_{tile}_DEM/Copernicus_DSM_COG_10_{tile}_DEM.tif'
            run(['curl', '-fL', '--proxy', PROXY, '-o', tif, url])
        tifs.append(tif)
    work = DEM_DIR / 'work'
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


def register():
    presets = ROOT/'lib/mapPhoto/presets.js'
    text = presets.read_text()
    imp = "import drobetaTurnuSeverin from './data/drobeta-turnu-severin.js';"
    if imp not in text:
        lines = text.splitlines(keepends=True)
        last = max(i for i, line in enumerate(lines) if line.startswith('import ') and './data/' in line)
        text = ''.join(lines[:last+1]) + imp + '\n' + ''.join(lines[last+1:])
    if "id: 'drobeta-turnu-severin'" not in text:
        entry = """  {
    id: 'drobeta-turnu-severin',
    continent: 'Europe',
    country: 'Romania',
    cityEn: 'DROBETA-TURNU SEVERIN',
    cityCn: '德罗贝塔-塞维林',
    short: '德罗贝塔-塞维林',
    subtitle: 'MEHEDINTI COUNTY · ROMANIA',
    locationName: 'Drobeta-Turnu Severin',
    locationCn: '德罗贝塔-塞维林',
    center: { lat: 44.6258, lng: 22.6532 },
    pin: { lat: 44.6258, lng: 22.6532 },
    skyColor: '#93A8B8',
    night: false,
    peak: null,
    waters: [],
    data: drobetaTurnuSeverin,
  },
"""
        pos = text.index('\n];\n\nexport function getPreset') + 1
        text = text[:pos] + entry + text[pos:]
    presets.write_text(text)


def main():
    size = PBF.stat().st_size if PBF.is_file() else 0
    if not math.floor(EXPECTED_PBF*.9) <= size <= math.ceil(EXPECTED_PBF*1.1):
        print(f'PBF 大小校验失败：{size:,} bytes；未切块。', file=sys.stderr)
        return 2
    print(f'PBF 大小校验通过：{size:,} bytes。')
    data = ROOT/'lib/mapPhoto/data/drobeta-turnu-severin.js'
    run([sys.executable, ROOT/'scripts/extract_region.py', '--pbf', PBF, '--id', CITY,
         '--label', 'Drobeta-Turnu Severin', '--center', f'{LAT},{LNG}', '--span', f'{SPAN[0]},{SPAN[1]}',
         '--outdir', data.parent])
    build_contours(data)
    if data.stat().st_size > 3_000_000:
        print(f'德罗贝塔-塞维林数据 {data.stat().st_size:,} bytes 超过 3 MB，放宽抽稀参数重跑。')
        run([sys.executable, ROOT/'scripts/extract_region.py', '--pbf', PBF, '--id', CITY,
             '--label', 'Drobeta-Turnu Severin', '--center', f'{LAT},{LNG}', '--span', f'{SPAN[0]},{SPAN[1]}',
             '--outdir', data.parent])
        build_contours(data, rdp_tol='0.0005', min_len_m='300')
    register()
    todo = ROOT/'scripts/presets-todo.md'
    batch = '2026-12-27 第276轮第5批：新增德罗贝塔-塞维林（Drobeta-Turnu Severin），由 `scripts/build-drobeta-turnu-severin-city.py` 生成。'
    todo_text = todo.read_text()
    if batch not in todo_text:
        todo.write_text(todo_text.rstrip() + '\n' + batch + '\n')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
