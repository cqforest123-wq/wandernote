#!/usr/bin/env python3
"""Build the five queued European city Map Photo presets from local PBFs.

PBFs are intentionally never downloaded here. All five are size-checked before
any cut starts, so a partial transfer cannot become preset data.
"""
import argparse
import importlib.util
import json
import math
import os
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
PBF_DIR = Path("/Volumes/1T/geofabrik-europe")
DEM_DIR = Path("/Volumes/1T/mapphoto-dem-europe-feb")
SPAN = (0.16, 0.12)  # lng, lat degrees
PROXY = "http://127.0.0.1:7890"
CONFIG = [
    {"id":"brussels","name":"Brussels","lat":50.8503,"lng":4.3517,"pbf":"belgium-latest.osm.pbf","expected":701_000_000,"country":"Belgium","country_en":"BELGIUM","country_cn":"比利时","city_cn":"布鲁塞尔","contour":"flat"},
    {"id":"amsterdam","name":"Amsterdam","lat":52.3676,"lng":4.9041,"pbf":"netherlands-latest.osm.pbf","expected":1_420_000_000,"country":"Netherlands","country_en":"NETHERLANDS","country_cn":"荷兰","city_cn":"阿姆斯特丹","contour":"flat"},
    {"id":"cologne","name":"Cologne","lat":50.9375,"lng":6.9603,"pbf":"nordrhein-westfalen-latest.osm.pbf","expected":920_000_000,"country":"Germany","country_en":"GERMANY","country_cn":"科隆","city_cn":"科隆","contour":"flat"},
    {"id":"frankfurt","name":"Frankfurt","lat":50.1109,"lng":8.6821,"pbf":"hessen-latest.osm.pbf","expected":349_000_000,"country":"Germany","country_en":"GERMANY","country_cn":"法兰克福","city_cn":"法兰克福","contour":"flat"},
    {"id":"munich","name":"Munich","lat":48.1351,"lng":11.5820,"pbf":"bayern-latest.osm.pbf","expected":861_000_000,"country":"Germany","country_en":"GERMANY","city_cn":"慕尼黑","contour":"hills"},
]
TOLERANCE = 0.10


def validate_pbf_sizes(config=CONFIG, pbf_dir=PBF_DIR, tolerance=TOLERANCE):
    """Return (valid, diagnostics); expected sizes use decimal bytes as in todo."""
    errors = []
    for city in config:
        path = Path(pbf_dir) / city["pbf"]
        actual = path.stat().st_size if path.is_file() else 0
        lo = math.floor(city["expected"] * (1 - tolerance))
        hi = math.ceil(city["expected"] * (1 + tolerance))
        if not lo <= actual <= hi:
            deficit = max(0, lo - actual)
            if actual == 0:
                why = "文件不存在或为空"
            elif actual < lo:
                why = f"不完整，至少还差 {deficit:,} bytes（{deficit / 1_000_000:.1f} MB 才进入允许范围）"
            else:
                why = f"超出允许范围上限 {hi:,} bytes；请核对包版本/大小"
            errors.append(f"{city['pbf']}: 实际 {actual:,} bytes，预期 {city['expected']:,} ±10%（{lo:,}–{hi:,}），{why}")
    return not errors, errors


def validate_config(config=CONFIG):
    ids = set()
    for c in config:
        required = {"id", "name", "lat", "lng", "pbf", "expected", "country", "country_en", "city_cn", "contour"}
        missing = required - c.keys()
        if missing:
            raise ValueError(f"{c.get('id', '?')}: missing {sorted(missing)}")
        if c["id"] in ids:
            raise ValueError(f"duplicate city id: {c['id']}")
        ids.add(c["id"])
        if not (-90 <= c["lat"] <= 90 and -180 <= c["lng"] <= 180 and c["expected"] > 0):
            raise ValueError(f"invalid coordinates or expected size: {c['id']}")
        if c["contour"] not in {"flat", "hills"}:
            raise ValueError(f"invalid contour profile: {c['id']}")
    if len(config) != 5:
        raise ValueError(f"expected five cities, got {len(config)}")


def registration_state(presets_text, city_id):
    """Pure idempotency check used before invoking existing registration helper."""
    return "already" if f"id: '{city_id}'" in presets_text else "needs-registration"


def load_builder():
    path = ROOT / "scripts/build-requested-regions.py"
    spec = importlib.util.spec_from_file_location("build_requested_regions", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def bbox(city):
    return [city["lng"] - SPAN[0]/2, city["lat"] - SPAN[1]/2,
            city["lng"] + SPAN[0]/2, city["lat"] + SPAN[1]/2]


def tile_names(box):
    minx, miny, maxx, maxy = box
    names = []
    for lat in range(math.floor(miny), math.floor(maxy) + 1):
        for lng in range(math.floor(minx), math.floor(maxx) + 1):
            names.append(f"{'N' if lat >= 0 else 'S'}{abs(lat):02d}_00_{'E' if lng >= 0 else 'W'}{abs(lng):03d}_00")
    return names


def run(cmd, **kwargs):
    print("  $ " + " ".join(map(str, cmd)), flush=True)
    subprocess.run(list(map(str, cmd)), check=True, **kwargs)


def build_contours(city, data_path, work_dir):
    box = bbox(city)
    tiles = []
    work_dir.mkdir(parents=True, exist_ok=True)
    for tile in tile_names(box):
        tif = DEM_DIR / f"{tile}.tif"
        if not tif.exists():
            url = f"https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_{tile}_DEM/Copernicus_DSM_COG_10_{tile}_DEM.tif"
            run(["curl", "-fL", "--proxy", PROXY, "-o", tif, url])
        tiles.append(tif)
    vrt = work_dir / f"{city['id']}.vrt"
    clipped = work_dir / f"{city['id']}-clip.tif"
    raw = work_dir / f"{city['id']}-raw.geojson"
    run(["gdalbuildvrt", "-overwrite", vrt, *tiles])
    run(["gdalwarp", "-overwrite", "-te", box[0]-0.02, box[1]-0.02, box[2]+0.02, box[3]+0.02, "-dstnodata", "-9999", vrt, clipped])
    run(["gdal_contour", "-a", "elev", "-i", "20", "-snodata", "-9999", "-f", "GeoJSON", clipped, raw])
    # Both profiles use the documented 20 m contour spacing. The flat profile
    # applies the dense-city thinning calibrated for Milan; Munich uses hills.
    tol, min_len = (0.0003, 200) if city["contour"] == "flat" else (0.0001, 50)
    run([sys.executable, ROOT / "scripts/build_contours.py", "--id", city["id"], "--in", raw,
         "--interval", "20", "--bbox", ",".join(map(str, box)), "--datafile", data_path,
         "--rdp-tol", str(tol), "--min-len-m", str(min_len), "--merge"])


def update_todo(todo_path):
    text = todo_path.read_text()
    for c in CONFIG:
        # Remove the exact row by its Chinese city name; retain all other queue entries.
        text = "\n".join(line for line in text.split("\n") if not line.startswith(f"| {c['city_cn']} "))
    text = text.replace("已生成 33 城。", "已生成 38 城。")
    todo_path.write_text(text)


def main():
    global DEM_DIR
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--pbf-dir", type=Path, default=PBF_DIR)
    ap.add_argument("--dem-dir", type=Path, default=DEM_DIR)
    ap.add_argument("--check-only", action="store_true", help="只检查五个 PBF，不切数据")
    args = ap.parse_args()
    DEM_DIR = args.dem_dir
    validate_config()
    ok, errors = validate_pbf_sizes(pbf_dir=args.pbf_dir)
    if not ok:
        print("PBF 校验失败；没有开始任何切块或文件修改：", file=sys.stderr)
        for error in errors:
            print(f"  - {error}", file=sys.stderr)
        return 2
    print("五个 PBF 大小均在预期 ±10% 范围内。")
    if args.check_only:
        return 0

    data_dir = ROOT / "lib/mapPhoto/data"
    presets_path = ROOT / "lib/mapPhoto/presets.js"
    builder = load_builder()
    span = f"{SPAN[0]},{SPAN[1]}"
    for city in CONFIG:
        path = data_dir / f"{city['id']}.js"
        run([sys.executable, ROOT / "scripts/extract_region.py", "--pbf", args.pbf_dir / city["pbf"],
             "--id", city["id"], "--label", city["name"], "--center", f"{city['lat']},{city['lng']}",
             "--span", span, "--outdir", data_dir])
        build_contours(city, path, args.dem_dir / "work")
        snippet = builder.preset_snippet(city["id"], city["lat"], city["lng"], city["name"],
                                        ("germany" if city["country"] == "Germany" else city["country"].lower(), 0, 0, 0, 0, "", city["country"], "Europe"))
        with presets_path.open() as f:
            current = f.read()
        if registration_state(current, city["id"]) == "already":
            print(f"{city['id']}: preset 已注册，跳过重复注册")
        else:
            entry = snippet.replace(f"cityEn: '{city['name'].upper()}'", f"cityEn: '{city['name'].upper()}'")
            entry = entry.replace(f"cityCn: '{city['name']}'", f"cityCn: '{city['city_cn']}'")
            entry = entry.replace(f"short: '{city['name']}'", f"short: '{city['city_cn']}'")
            entry = entry.replace(f"subtitle: '{city['country'].upper()}'", f"subtitle: '{city['country_en']} · EUROPE'")
            entry = entry.replace(f"locationCn: '{city['name']}'", f"locationCn: '{city['city_cn']}'")
            builder.register_preset(str(presets_path), city["id"], entry)
        # Ensure existing city imports use collision-free camel case.
        text = presets_path.read_text()
        var = city["id"].replace("-", "_")
        if f"from './data/{city['id']}.js';" not in text:
            imports = [line for line in text.splitlines(keepends=True) if line.startswith("import ") and "./data/" in line]
            at = sum(len(line) for line in imports)
            text = text[:at] + f"import {var} from './data/{city['id']}.js';\n" + text[at:]
            presets_path.write_text(text)
    update_todo(ROOT / "scripts/presets-todo.md")
    validator = ROOT / "scripts/build-requested-regions.py"
    run([sys.executable, validator, "--validate-only"])
    for city in CONFIG:
        data = builder.load_data_file(data_dir / f"{city['id']}.js")
        features = data.get("features", [])
        roads = sum((f.get("properties") or {}).get("kind") in {"major", "minor", "coast"} for f in features)
        contours = sum((f.get("properties") or {}).get("kind") == "contour" for f in features)
        size = (data_dir / (city["id"] + ".js")).stat().st_size
        print(f"REPORT {city['id']}: bytes={size} road_features={roads} contours={contours}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
