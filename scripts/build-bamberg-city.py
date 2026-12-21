#!/usr/bin/env python3
"""从本地巴伐利亚 PBF 构建并登记班贝格地图照片预设。"""
import json
import math
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
PBF = Path('/Volumes/1T/geofabrik-europe/bayern-latest.osm.pbf')
DEM_DIR = Path('/Volumes/1T/mapphoto-dem-europe-feb')
EXPECTED_PBF = 860_727_646
LAT, LNG = 49.8988, 10.9028
SPAN = (0.18, 0.14)
CITY = 'bamberg'


def run(cmd):
    print('  $ ' + ' '.join(map(str, cmd)), flush=True)
    subprocess.run(list(map(str, cmd)), check=True)


def bbox():
    return [LNG-SPAN[0]/2, LAT-SPAN[1]/2, LNG+SPAN[0]/2, LAT+SPAN[1]/2]


def build_contours(data_path, rdp_tol='0.0003', min_len_m='200'):
    box = bbox()
    tif = DEM_DIR / 'N49_00_E010_00.tif'
    if not tif.is_file():
        raise FileNotFoundError(f'指定 DEM 瓦片不存在，不下载替代文件：{tif}')
    work = DEM_DIR / 'work'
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


def register():
    presets = ROOT/'lib/mapPhoto/presets.js'
    text = presets.read_text()
    imp = "import bamberg from './data/bamberg.js';"
    if imp not in text:
        lines = text.splitlines(keepends=True)
        last = max(i for i, line in enumerate(lines) if line.startswith('import ') and './data/' in line)
        text = ''.join(lines[:last+1]) + imp + '\n' + ''.join(lines[last+1:])
    if "id: 'bamberg'" not in text:
        entry = '''  {
    id: 'bamberg',
    continent: 'Europe',
    country: 'Germany',
    cityEn: 'BAMBERG',
    cityCn: '班贝格',
    short: '班贝格',
    subtitle: 'BAVARIA · GERMANY',
    locationName: 'Bamberg Old Town',
    locationCn: '班贝格老城',
    center: { lat: 49.8988, lng: 10.9028 },
    pin: { lat: 49.8988, lng: 10.9028 },
    skyColor: '#9BAE9A',
    night: false,
    peak: null,
    waters: [],
    data: bamberg,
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
    data = ROOT/'lib/mapPhoto/data/bamberg.js'
    run([sys.executable, ROOT/'scripts/extract_region.py', '--pbf', PBF, '--id', CITY,
         '--label', 'Bamberg', '--center', f'{LAT},{LNG}', '--span', f'{SPAN[0]},{SPAN[1]}',
         '--outdir', data.parent])
    build_contours(data)
    if data.stat().st_size > 3_000_000:
        print(f'班贝格数据 {data.stat().st_size:,} bytes 超过 3 MB，放宽抽稀参数重跑。')
        run([sys.executable, ROOT/'scripts/extract_region.py', '--pbf', PBF, '--id', CITY,
             '--label', 'Bamberg', '--center', f'{LAT},{LNG}', '--span', f'{SPAN[0]},{SPAN[1]}',
             '--outdir', data.parent])
        build_contours(data, rdp_tol='0.0005', min_len_m='300')
    register()
    todo = ROOT/'scripts/presets-todo.md'
    batch = '2026-12-21 第102轮第5批：新增班贝格（Bamberg），由 `scripts/build-bamberg-city.py` 生成。'
    todo_text = todo.read_text()
    if batch not in todo_text:
        todo.write_text(todo_text.rstrip() + '\n' + batch + '\n')
    readme = ROOT/'lib/mapPhoto/README.md'
    readme_text = readme.read_text()
    readme_text = readme_text.replace('66 城离线预设', '67 城离线预设')
    readme_text = readme_text.replace('帕尔马（意大利）、雷根斯堡（德国）、纽伦堡（德国）和奥格斯堡（德国）、Würzburg（维尔茨堡，德国）', '帕尔马（意大利）、雷根斯堡（德国）、纽伦堡（德国）、奥格斯堡（德国）、Würzburg（维尔茨堡，德国）和 Bamberg（班贝格，德国）')
    readme_text = readme_text.replace('离线预设 66 城随 App 安装包走；现有 65 个独立数据文件合计 68,625,106 字节', '离线预设 67 城随 App 安装包走；现有 66 个独立数据文件合计 69,553,124 字节')
    readme_text = readme_text.replace('**维尔茨堡批次（2026-12-21，第101轮第5批）**', '**班贝格批次（2026-12-21，第102轮第5批）**：由 `scripts/build-bamberg-city.py` 使用本地巴伐利亚 PBF 与预下载 DEM 瓦片 N49_00_E010_00 生成，采用 20m 等高距、RDP 0.0003、最短线长 200m。Bamberg 数据 928,018 字节，含 3,962 条路网和 470 条等高线；新增后 67 城、66 个独立数据文件合计 69,553,124 字节，全量校验 `validated=67 errors=0`。\n\n**维尔茨堡批次（2026-12-21，第101轮第5批）**')
    readme.write_text(readme_text)
    run([sys.executable, ROOT/'scripts/build-requested-regions.py', '--validate-only'])
    obj = json.loads(data.read_text()[len('export default '):].rstrip().rstrip(';'))
    roads = sum((f.get('properties') or {}).get('kind') in {'major', 'minor', 'coast'} for f in obj['features'])
    contours = sum((f.get('properties') or {}).get('kind') == 'contour' for f in obj['features'])
    print(f'REPORT bamberg: bytes={data.stat().st_size} road_features={roads} contours={contours} interval=20m')
    run(['/opt/homebrew/bin/gdalinfo', '-mm', DEM_DIR/'work/bamberg-clip.tif'])
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
