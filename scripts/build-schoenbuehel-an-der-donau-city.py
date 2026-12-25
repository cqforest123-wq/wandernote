#!/usr/bin/env python3
"""从本地奥地利 PBF 与 DEM 构建并登记多瑙河畔舍恩比赫尔地图照片预设。"""
import math
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
PBF = Path('/Volumes/1T/geofabrik-europe/austria-latest.osm.pbf')
DEM_DIR = Path('/Volumes/1T/mapphoto-dem-europe-feb')
EXPECTED_PBF = 818_745_482
LAT, LNG = 48.2553, 15.373
SPAN = (0.18, 0.14)
PROXY = 'http://127.0.0.1:7890'
CITY = 'schoenbuehel-an-der-donau'


def run(cmd):
    print('  $ ' + ' '.join(map(str, cmd)), flush=True)
    subprocess.run(list(map(str, cmd)), check=True)


def bbox():
    return [LNG-SPAN[0]/2, LAT-SPAN[1]/2, LNG+SPAN[0]/2, LAT+SPAN[1]/2]


def build_contours(data_path, rdp_tol='0.0003', min_len_m='200'):
    box = bbox()
    DEM_DIR.mkdir(parents=True, exist_ok=True)
    # 多瑙河畔舍恩比赫尔 bbox 全在 N48/E015 瓦片内（本地已有，缺则经代理下载）。
    tiles = ["N48_00_E015_00"]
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
    imp = "import schoenbuehelAnDerDonau from './data/schoenbuehel-an-der-donau.js';"
    if imp not in text:
        lines = text.splitlines(keepends=True)
        last = max(i for i, line in enumerate(lines) if line.startswith('import ') and './data/' in line)
        text = ''.join(lines[:last+1]) + imp + '\n' + ''.join(lines[last+1:])
    if "id: 'schoenbuehel-an-der-donau'" not in text:
        entry = '''  {
    id: 'schoenbuehel-an-der-donau',
    continent: 'Europe',
    country: 'Austria',
    cityEn: 'SCHÖNBÜHEL AN DER DONAU',
    cityCn: '多瑙河畔舍恩比赫尔',
    short: '舍恩比赫尔',
    subtitle: 'LOWER AUSTRIA · AUSTRIA',
    locationName: 'Schönbühel an der Donau',
    locationCn: '多瑙河畔舍恩比赫尔',
    center: { lat: 48.2553, lng: 15.373 },
    pin: { lat: 48.2553, lng: 15.373 },
    skyColor: '#93A8B8',
    night: false,
    peak: null,
    waters: [],
    data: schoenbuehelAnDerDonau,
  },
'''
        pos = text.index('\n];\n\nexport function getPreset') + 1
        text = text[:pos] + entry + text[pos:]
    presets.write_text(text)


def main():
    size = PBF.stat().st_size if PBF.is_file() else 0
    if not math.floor(EXPECTED_PBF*.9) <= size <= math.ceil(EXPECTED_PBF*1.1):
        print(f'PBF 大小校验失败：{size:,} bytes；未切块。', file=sys.stderr)
        return 2
    print(f'PBF 大小校验通过：{size:,} bytes。')
    data = ROOT/'lib/mapPhoto/data/schoenbuehel-an-der-donau.js'
    run([sys.executable, ROOT/'scripts/extract_region.py', '--pbf', PBF, '--id', CITY,
         '--label', 'Schönbühel an der Donau', '--center', f'{LAT},{LNG}', '--span', f'{SPAN[0]},{SPAN[1]}',
         '--outdir', data.parent])
    build_contours(data)
    if data.stat().st_size > 3_000_000:
        print(f'多瑙河畔舍恩比赫尔数据 {data.stat().st_size:,} bytes 超过 3 MB，放宽抽稀参数重跑。')
        run([sys.executable, ROOT/'scripts/extract_region.py', '--pbf', PBF, '--id', CITY,
             '--label', 'Schönbühel an der Donau', '--center', f'{LAT},{LNG}', '--span', f'{SPAN[0]},{SPAN[1]}',
             '--outdir', data.parent])
        build_contours(data, rdp_tol='0.0005', min_len_m='300')
    register()
    todo = ROOT/'scripts/presets-todo.md'
    batch = '2026-12-25 第254轮第5批：新增多瑙河畔舍恩比赫尔（Schönbühel an der Donau），由 `scripts/build-schoenbuehel-an-der-donau-city.py` 生成。'
    todo_text = todo.read_text()
    if batch not in todo_text:
        todo.write_text(todo_text.rstrip() + '\n' + batch + '\n')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
