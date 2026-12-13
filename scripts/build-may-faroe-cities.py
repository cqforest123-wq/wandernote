#!/usr/bin/env python3
"""构建赫尔辛基与瓦加两个地图照片预设。"""
import argparse
import importlib.util
import math
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
PBF_DIR = Path("/Volumes/1T/geofabrik-europe")
DEM_DIR = Path("/Volumes/1T/mapphoto-dem-may-faroe")
SPAN = (0.16, 0.12)  # 经度、纬度
PROXY = "http://127.0.0.1:7890"
CONTOUR_PROFILES = {
    "flat": {"interval": 20, "rdp_tol": 0.0003, "min_len_m": 200},
    "mountain": {"interval": 50, "rdp_tol": 0.0001, "min_len_m": 50},
}
CONFIG = [
    {"id": "helsinki", "name": "Helsinki", "lat": 60.1699, "lng": 24.9384,
     "pbf": "finland-latest.osm.pbf", "expected": 780_000_000,
     "country": "Finland", "country_en": "FINLAND", "country_cn": "芬兰",
     "city_cn": "赫尔辛基", "contour": "flat"},
    {"id": "vagar", "name": "Vágar", "lat": 62.0636, "lng": -7.2772,
     "pbf": "faroe-islands-latest.osm.pbf", "expected": 8_000_000,
     "country": "Faroe Islands", "country_en": "FAROE ISLANDS",
     "country_cn": "法罗群岛", "city_cn": "瓦加", "contour": "mountain"},
]
TOLERANCE = 0.10


def validate_pbf_sizes(config=CONFIG, pbf_dir=PBF_DIR, tolerance=TOLERANCE):
    """检查本地 PBF 是否完整，返回 (是否通过, 诊断信息)。"""
    errors = []
    for city in config:
        path = Path(pbf_dir) / city["pbf"]
        actual = path.stat().st_size if path.is_file() else 0
        lo = math.floor(city["expected"] * (1 - tolerance))
        hi = math.ceil(city["expected"] * (1 + tolerance))
        if not lo <= actual <= hi:
            if actual == 0:
                why = "文件不存在或为空"
            elif actual < lo:
                deficit = lo - actual
                why = f"不完整，至少还差 {deficit:,} bytes（{deficit / 1_000_000:.1f} MB 才进入允许范围）"
            else:
                why = f"超出允许范围上限 {hi:,} bytes；请核对包版本/大小"
            errors.append(f"{city['pbf']}: 实际 {actual:,} bytes，预期 {city['expected']:,} ±10%（{lo:,}–{hi:,}），{why}")
    return not errors, errors


def validate_config(config=CONFIG):
    ids = set()
    required = {"id", "name", "lat", "lng", "pbf", "expected", "country",
                "country_en", "country_cn", "city_cn", "contour"}
    for city in config:
        missing = required - city.keys()
        if missing:
            raise ValueError(f"{city.get('id', '?')}: 缺少字段 {sorted(missing)}")
        if city["id"] in ids:
            raise ValueError(f"重复城市 id: {city['id']}")
        ids.add(city["id"])
        if not (-90 <= city["lat"] <= 90 and -180 <= city["lng"] <= 180 and city["expected"] > 0):
            raise ValueError(f"坐标或预期大小无效: {city['id']}")
        if city["contour"] not in CONTOUR_PROFILES:
            raise ValueError(f"等高线档位无效: {city['id']}")
    if len(config) != 2:
        raise ValueError(f"预期两个城市，实际 {len(config)}")


def registration_state(presets_text, city_id):
    return "already" if f"id: '{city_id}'" in presets_text else "needs-registration"


def load_builder():
    path = ROOT / "scripts/build-requested-regions.py"
    spec = importlib.util.spec_from_file_location("build_requested_regions", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def bbox(city):
    return [city["lng"] - SPAN[0] / 2, city["lat"] - SPAN[1] / 2,
            city["lng"] + SPAN[0] / 2, city["lat"] + SPAN[1] / 2]


def tile_names(box):
    minx, miny, maxx, maxy = box
    return [f"{'N' if lat >= 0 else 'S'}{abs(lat):02d}_00_{'E' if lng >= 0 else 'W'}{abs(lng):03d}_00"
            for lat in range(math.floor(miny), math.floor(maxy) + 1)
            for lng in range(math.floor(minx), math.floor(maxx) + 1)]


def run(cmd):
    print("  $ " + " ".join(map(str, cmd)), flush=True)
    subprocess.run(list(map(str, cmd)), check=True)


def build_contours(city, data_path, work_dir, dem_dir):
    box = bbox(city)
    work_dir.mkdir(parents=True, exist_ok=True)
    tiles = []
    for tile in tile_names(box):
        tif = dem_dir / f"{tile}.tif"
        if not tif.exists():
            url = f"https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_{tile}_DEM/Copernicus_DSM_COG_10_{tile}_DEM.tif"
            run(["curl", "-fL", "--proxy", PROXY, "-o", tif, url])
        tiles.append(tif)
    vrt = work_dir / f"{city['id']}.vrt"
    clipped = work_dir / f"{city['id']}-clip.tif"
    raw = work_dir / f"{city['id']}-raw.geojson"
    run(["gdalbuildvrt", "-overwrite", vrt, *tiles])
    run(["gdalwarp", "-overwrite", "-te", box[0] - 0.02, box[1] - 0.02,
         box[2] + 0.02, box[3] + 0.02, "-dstnodata", "-9999", vrt, clipped])
    profile = CONTOUR_PROFILES[city["contour"]]
    run(["gdal_contour", "-a", "elev", "-i", str(profile["interval"]),
         "-snodata", "-9999", "-f", "GeoJSON", clipped, raw])
    run([sys.executable, ROOT / "scripts/build_contours.py", "--id", city["id"],
         "--in", raw, "--interval", str(profile["interval"]), "--bbox",
         ",".join(map(str, box)), "--datafile", data_path,
         "--rdp-tol", str(profile["rdp_tol"]), "--min-len-m",
         str(profile["min_len_m"]), "--merge"])


def update_todo(todo_path):
    text = todo_path.read_text()
    for city in CONFIG:
        text = "\n".join(line for line in text.split("\n")
                          if not line.startswith(f"| {city['city_cn']} "))
    text = text.replace("已生成 38 城。", "已生成 40 城。")
    text = text.replace(
        "# 预设待办清单（2026-12-13 欧洲扩充批次后）",
        "# 预设待办清单（2026-12-13 赫尔辛基与法罗群岛批次后）")
    text = text.replace(
        "2026-12-13 欧洲批次新增布鲁塞尔、阿姆斯特丹、科隆、法兰克福、慕尼黑；由 `scripts/build-europe-feb-cities.py` 生成并验证。五个完整 Geofabrik 包保留在 `/Volumes/1T/geofabrik-europe/`。以下为剩余待办城市。",
        "2026-12-13 欧洲批次新增布鲁塞尔、阿姆斯特丹、科隆、法兰克福、慕尼黑；由 `scripts/build-europe-feb-cities.py` 生成并验证。随后新增赫尔辛基与瓦加，由 `scripts/build-may-faroe-cities.py` 生成并验证。Geofabrik 包保留在 `/Volumes/1T/geofabrik-europe/`。以下为剩余待办城市。")
    todo_path.write_text(text)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pbf-dir", type=Path, default=PBF_DIR)
    parser.add_argument("--dem-dir", type=Path, default=DEM_DIR)
    parser.add_argument("--check-only", action="store_true", help="只检查两个 PBF，不切数据")
    args = parser.parse_args()
    validate_config()
    ok, errors = validate_pbf_sizes(pbf_dir=args.pbf_dir)
    if not ok:
        print("PBF 校验失败；没有开始任何切块或文件修改：", file=sys.stderr)
        for error in errors:
            print(f"  - {error}", file=sys.stderr)
        return 2
    print("两个 PBF 大小均在预期 ±10% 范围内。")
    if args.check_only:
        return 0

    data_dir = ROOT / "lib/mapPhoto/data"
    presets_path = ROOT / "lib/mapPhoto/presets.js"
    builder = load_builder()
    for city in CONFIG:
        data_path = data_dir / f"{city['id']}.js"
        run([sys.executable, ROOT / "scripts/extract_region.py", "--pbf",
             args.pbf_dir / city["pbf"], "--id", city["id"], "--label", city["name"],
             "--center", f"{city['lat']},{city['lng']}", "--span",
             f"{SPAN[0]},{SPAN[1]}", "--outdir", data_dir])
        build_contours(city, data_path, args.dem_dir / "work", args.dem_dir)
        country_key = city["country"].lower().replace(" ", "-")
        snippet = builder.preset_snippet(city["id"], city["lat"], city["lng"],
                                         city["name"], (country_key, 0, 0, 0, 0,
                                                        "", city["country"], "Europe"))
        snippet = snippet.replace(f"cityEn: '{city['name'].upper()}'",
                                  f"cityEn: '{'VAGAR' if city['id'] == 'vagar' else city['name'].upper()}'")
        snippet = snippet.replace(f"cityCn: '{city['name']}'", f"cityCn: '{city['city_cn']}'")
        snippet = snippet.replace(f"short: '{city['name']}'", f"short: '{city['city_cn']}'")
        snippet = snippet.replace(f"subtitle: '{city['country'].upper()}'",
                                  f"subtitle: '{city['country_en']} · EUROPE'")
        snippet = snippet.replace(f"locationCn: '{city['name']}'",
                                  f"locationCn: '{city['city_cn']}'")
        current = presets_path.read_text()
        if registration_state(current, city["id"]) == "already":
            print(f"{city['id']}: preset 已注册，跳过重复注册")
        else:
            builder.register_preset(str(presets_path), city["id"], snippet)
        update = presets_path.read_text()
        var = city["id"]
        if f"import {var} from './data/{city['id']}.js';" not in update:
            imports = [line for line in update.splitlines(keepends=True)
                       if line.startswith("import ") and "./data/" in line]
            at = sum(map(len, imports))
            update = update[:at] + f"import {var} from './data/{city['id']}.js';\n" + update[at:]
            presets_path.write_text(update)
    update_todo(ROOT / "scripts/presets-todo.md")
    run([sys.executable, ROOT / "scripts/build-requested-regions.py", "--validate-only"])
    for city in CONFIG:
        data = builder.load_data_file(data_dir / f"{city['id']}.js")
        features = data.get("features", [])
        roads = sum((f.get("properties") or {}).get("kind") in {"major", "minor", "coast"} for f in features)
        contours = sum((f.get("properties") or {}).get("kind") == "contour" for f in features)
        size = (data_dir / f"{city['id']}.js").stat().st_size
        print(f"REPORT {city['id']}: bytes={size} road_features={roads} contours={contours}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
