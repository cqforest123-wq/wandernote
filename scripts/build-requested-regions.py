#!/usr/bin/env python3
"""Build Map Photo regions for the phone's pending requests, in one go.

The phone keeps "申请采集此地" requests ONLY locally
(`wandernote-map-photo-cache/pending-requests.json`, never uploaded).
The editor exports them to `wandernote-map-photo/map-requests-export.json`;
copy that file to this machine (AirDrop / Files / USB) and run:

  python3 scripts/build-requested-regions.py \
      --requests /path/to/map-requests-export.json

For each request the script:
  1. validates coordinates and the 0.16 x 0.12 deg window, dedupes
     (0.01 deg key + slug), and skips ids that already exist as a
     preset or data file (--force overrides),
  2. works out which Geofabrik extract covers the coordinates (coarse
     bbox table below; a HEAD request checks the URL really exists
     before downloading - Geofabrik changes sub-region names sometimes),
  3. downloads that country's .osm.pbf once into --pbfdir (reused across
     requests; --clean-pbf deletes them afterwards),
  4. cuts the window with scripts/extract_region.py (osmium, local,
     no API), writing lib/mapPhoto/data/<id>.js,
  5. registers the preset in lib/mapPhoto/presets.js (import + entry;
     --no-register only appends the snippet to presets-to-add.md),
  6. validates the result (pin/center inside bbox, bbox matches the
     window, linework renderable, contour presence) and writes a
     report (preset-build-report.json + .md next to this script).

`--validate-only` runs step 6 over every existing preset without
building anything - use it after hand edits or contour merges.
Missing contours are a WARNING, not a failure: contour lines come
from the DEM pipeline (scripts/build_contours.py), and flat/ocean
windows legitimately have few or none.

Nothing is uploaded anywhere. OSM data, ODbL, (c) OpenStreetMap
contributors - the built .js files carry the same attribution line.

Prerequisites on the build machine: python3, osmium-tool
(`brew install osmium-tool`), curl, and enough disk for one country
extract at a time (China ~2.5 GB, France ~2 GB, Japan ~1 GB, most
others < 1 GB). Check `df -h` first - the Air is short on disk.
Use --dry-run to see what would happen without downloading anything.
"""
import argparse
import datetime
import json
import math
import os
import re
import subprocess
import sys
import urllib.request

# (name, min_lng, min_lat, max_lng, max_lat, geofabrik_path, country, continent)
REGIONS = [
    ("china", 73, 18, 135, 54, "asia/china-latest.osm.pbf", "China", "Asia"),
    ("hong-kong", 113.8, 22.15, 114.5, 22.6, "asia/china/hong-kong-latest.osm.pbf", "China", "Asia"),
    ("japan-kanto", 138.5, 34.5, 141.5, 37.5, "asia/japan/kanto-latest.osm.pbf", "Japan", "Asia"),
    ("japan", 129, 31, 146, 46, "asia/japan-latest.osm.pbf", "Japan", "Asia"),
    ("singapore", 103.6, 1.2, 104.1, 1.5, "asia/singapore-latest.osm.pbf", "Singapore", "Asia"),
    ("thailand", 97, 5, 106, 21, "asia/thailand-latest.osm.pbf", "Thailand", "Asia"),
    ("south-korea", 126, 33, 130, 39, "asia/south-korea-latest.osm.pbf", "South Korea", "Asia"),
    ("new-zealand", 166, -48, 179, -34, "australia-oceania/new-zealand/new-zealand-latest.osm.pbf", "New Zealand", "Oceania"),
    ("australia-nsw", 141, -38, 154, -28, "australia-oceania/australia/new-south-wales-latest.osm.pbf", "Australia", "Oceania"),
    ("australia-vic", 141, -39, 150, -34, "australia-oceania/australia/victoria-latest.osm.pbf", "Australia", "Oceania"),
    ("faroe-islands", -8, 61, -6, 63, "europe/faroe-islands-latest.osm.pbf", "Faroe Islands", "Europe"),
    ("denmark", 8, 54, 13, 58, "europe/denmark-latest.osm.pbf", "Denmark", "Europe"),
    ("france-idf", 1.5, 48, 3.5, 49.5, "europe/france/ile-de-france-latest.osm.pbf", "France", "Europe"),
    ("france", -5, 41, 10, 51, "europe/france-latest.osm.pbf", "France", "Europe"),
    ("italy", 6, 35, 19, 48, "europe/italy-latest.osm.pbf", "Italy", "Europe"),
    ("germany", 5, 47, 15, 55, "europe/germany-latest.osm.pbf", "Germany", "Europe"),
    ("netherlands", 3, 50, 8, 54, "europe/netherlands-latest.osm.pbf", "Netherlands", "Europe"),
    ("switzerland", 6, 45, 11, 48, "europe/switzerland-latest.osm.pbf", "Switzerland", "Europe"),
    ("belgium", 2.5, 49.5, 6.5, 51.5, "europe/belgium-latest.osm.pbf", "Belgium", "Europe"),
    ("luxembourg", 5.7, 49.4, 6.6, 50.2, "europe/luxembourg-latest.osm.pbf", "Luxembourg", "Europe"),
    ("liechtenstein", 9.4, 47.0, 9.7, 47.3, "europe/liechtenstein-latest.osm.pbf", "Liechtenstein", "Europe"),
    ("finland", 19, 59, 32, 71, "europe/finland-latest.osm.pbf", "Finland", "Europe"),
    ("austria", 9, 46, 17, 49, "europe/austria-latest.osm.pbf", "Austria", "Europe"),
    ("spain", -10, 35, 5, 44, "europe/spain-latest.osm.pbf", "Spain", "Europe"),
    ("uk-london", -0.6, 51.3, 0.4, 51.8, "europe/united-kingdom/england/greater-london-latest.osm.pbf", "United Kingdom", "Europe"),
    ("egypt", 24, 22, 37, 32, "africa/egypt-latest.osm.pbf", "Egypt", "Africa"),
    ("us-new-york", -80, 40, -71, 45, "north-america/us/new-york-latest.osm.pbf", "United States", "North America"),
    ("us-california", -125, 32, -114, 42, "north-america/us/california-latest.osm.pbf", "United States", "North America"),
    ("us-texas", -107, 25, -93, 37, "north-america/us/texas-latest.osm.pbf", "United States", "North America"),
    ("us-florida", -88, 24, -80, 31, "north-america/us/florida-latest.osm.pbf", "United States", "North America"),
    ("canada-ontario", -95, 41, -74, 57, "north-america/canada/ontario-latest.osm.pbf", "Canada", "North America"),
    ("brazil", -74, -34, -34, 6, "south-america/brazil-latest.osm.pbf", "Brazil", "South America"),
]

GEOFABRIK_BASE = "https://download.geofabrik.de/"
DEFAULT_SPAN = (0.16, 0.12)  # lng, lat degrees - same as existing presets


def slugify(label, lat, lng):
    s = re.sub(r"[^a-z0-9]+", "-", (label or "").lower()).strip("-")
    return s or f"req-{lat:.2f}-{lng:.2f}".replace(".", "p").replace("-", "m")


# Coarse country outlines (lng, lat) for the overlapping European boxes:
# rectangles cannot separate Cologne from the Netherlands, Munich from
# Austria, or Como/Milan from Switzerland. Polygon matches win over
# bbox matches; both fall back to smallest area.
POLYGONS = {
    "liechtenstein": [(9.47, 47.27), (9.64, 47.27), (9.64, 47.05), (9.47, 47.05)],
    "luxembourg": [(5.75, 50.18), (6.13, 50.13), (6.53, 49.87), (6.35, 49.45), (5.85, 49.45)],
    "belgium": [(2.55, 51.35), (4.8, 51.35), (5.6, 51.0), (6.4, 49.9), (5.9, 49.5), (4.2, 49.9), (2.9, 50.8)],
    "netherlands": [(3.4, 51.4), (5.0, 53.4), (7.2, 53.4), (7.0, 52.0), (6.8, 51.8), (6.0, 50.75), (5.6, 51.0), (4.8, 51.35), (3.4, 51.35)],
    "germany": [(6.0, 53.6), (8.0, 54.9), (14.0, 54.0), (14.4, 51.0), (12.0, 49.0), (13.8, 48.6), (12.9, 47.6), (10.0, 47.3), (7.6, 47.6), (6.1, 49.5), (6.0, 51.0), (6.8, 51.8), (7.0, 52.0), (7.2, 53.4)],
    "switzerland": [(5.95, 46.45), (6.8, 47.6), (8.5, 47.7), (9.6, 47.5), (10.45, 46.9), (9.9, 46.2), (8.9, 45.95), (7.0, 46.05), (6.05, 46.1)],
    "austria": [(9.7, 47.3), (12.9, 47.6), (13.8, 48.6), (16.9, 48.4), (17.2, 47.9), (14.0, 46.6), (10.4, 46.7)],
    "italy": [(6.8, 45.2), (7.9, 46.4), (9.0, 46.5), (10.4, 46.7), (12.3, 46.6), (13.7, 45.6), (13.6, 44.5), (18.5, 40.2), (16.0, 38.0), (15.7, 40.0), (12.0, 42.0), (10.3, 43.5), (7.8, 43.9), (6.6, 44.2)],
    "france": [(-4.8, 48.4), (0.0, 49.7), (2.0, 51.1), (6.1, 49.5), (7.6, 47.6), (6.75, 46.0), (6.6, 44.2), (7.5, 43.6), (3.0, 42.4), (-1.8, 43.4), (-1.2, 45.7)],
}


def _in_polygon(lng, lat, poly):
    inside = False
    j = len(poly) - 1
    for i in range(len(poly)):
        xi, yi = poly[i]
        xj, yj = poly[j]
        if (yi > lat) != (yj > lat) and lng < (xj - xi) * (lat - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


def find_region(lat, lng):
    by_name = {r[0]: r for r in REGIONS}
    poly_matches = [by_name[n] for n, poly in POLYGONS.items()
                    if n in by_name and _in_polygon(lng, lat, poly)]
    if poly_matches:
        return min(poly_matches, key=lambda r: (r[3] - r[1]) * (r[4] - r[2]))
    matches = [r for r in REGIONS
               if r[1] <= lng <= r[3] and r[2] <= lat <= r[4]]
    if not matches:
        return None
    return min(matches, key=lambda r: (r[3] - r[1]) * (r[4] - r[2]))


def url_exists(url):
    req = urllib.request.Request(url, method="HEAD")
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return resp.status == 200
    except Exception:
        return False


def run(cmd):
    print("  $ " + " ".join(cmd))
    subprocess.run(cmd, check=True)


# --- request validation / dedup (mirrors lib/mapPhoto/pendingRequests.js) ---

def validate_request(req, span=DEFAULT_SPAN):
    """Return (lat, lng, label) or raise ValueError with a human reason."""
    if not isinstance(req, dict) or not isinstance(req.get("center"), dict):
        raise ValueError("缺少中心坐标")
    lat, lng = req["center"].get("lat"), req["center"].get("lng")
    if not isinstance(lat, (int, float)) or not isinstance(lng, (int, float)) \
            or isinstance(lat, bool) or isinstance(lng, bool) \
            or not math.isfinite(lat) or not math.isfinite(lng):
        raise ValueError("中心坐标不是有效数字")
    if not -90 <= lat <= 90:
        raise ValueError(f"纬度超出范围（{lat}）")
    if not -180 <= lng <= 180:
        raise ValueError(f"经度超出范围（{lng}）")
    if abs(lat) + span[1] / 2 > 90:
        raise ValueError("太靠近极点，取数窗口超出纬度范围")
    if abs(lng) + span[0] / 2 > 180:
        raise ValueError("太靠近 180 度经线，取数窗口超出经度范围")
    label = req.get("label") if isinstance(req.get("label"), str) else ""
    return float(lat), float(lng), label


def request_key(lat, lng):
    return f"{lat:.2f},{lng:.2f}"


def bbox_for(lat, lng, span=DEFAULT_SPAN):
    return [lng - span[0] / 2, lat - span[1] / 2, lng + span[0] / 2, lat + span[1] / 2]


def prepare_requests(requests, existing_ids, existing_data, span=DEFAULT_SPAN, force=False):
    """Validate + dedupe. Returns (todo, skipped) where todo entries are
    dicts {id, lat, lng, label} and skipped are {id/label, reason}."""
    todo, skipped = [], []
    seen_keys, seen_slugs = set(), set()
    for req in requests:
        try:
            lat, lng, label = validate_request(req, span)
        except ValueError as e:
            skipped.append({"label": (req.get("label") if isinstance(req, dict) else None) or "?", "reason": f"坐标无效：{e}"})
            continue
        req_id = slugify(label, lat, lng)
        key = request_key(lat, lng)
        if key in seen_keys:
            skipped.append({"id": req_id, "reason": "与前面待办重复（0.01 度内）"})
            continue
        if req_id in seen_slugs:
            skipped.append({"id": req_id, "reason": "与前面待办 slug 冲突"})
            continue
        seen_keys.add(key)
        seen_slugs.add(req_id)
        if not force and req_id in existing_ids:
            skipped.append({"id": req_id, "reason": "已是现有预设，跳过（--force 可重切）"})
            continue
        if not force and req_id in existing_data:
            skipped.append({"id": req_id, "reason": "数据文件已存在，跳过（--force 可重切）"})
            continue
        todo.append({"id": req_id, "lat": lat, "lng": lng, "label": label})
    return todo, skipped


# --- presets.js parsing / registration ---

def parse_presets(text):
    """Return (ids, entries) - entries: {id, center, pin, data_var}."""
    imports = dict(re.findall(r"import\s+(\w+)\s+from\s+'\./data/([\w-]+)\.js';", text))
    var_to_file = {var: fname for var, fname in imports.items()}
    entries = []
    for m in re.finditer(
            r"id:\s*'([\w-]+)',.*?center:\s*\{\s*lat:\s*([-\d.]+),\s*lng:\s*([-\d.]+)\s*\},"
            r".*?pin:\s*\{\s*lat:\s*([-\d.]+),\s*lng:\s*([-\d.]+)\s*\},.*?data:\s*(\w+),",
            text, re.S):
        entries.append({
            "id": m.group(1),
            "center": {"lat": float(m.group(2)), "lng": float(m.group(3))},
            "pin": {"lat": float(m.group(4)), "lng": float(m.group(5))},
            "data_file": var_to_file.get(m.group(6)),
        })
    return {e["id"] for e in entries}, entries


def preset_snippet(req_id, lat, lng, label, region):
    name = label or req_id
    country = region[6] if region else ""
    continent = region[7] if region else ""
    return (
        "  {\n"
        f"    id: '{req_id}',\n"
        f"    continent: '{continent}',\n"
        f"    country: '{country}',\n"
        f"    cityEn: '{name.upper()}',\n"
        f"    cityCn: '{name}',\n"
        f"    short: '{name}',\n"
        f"    subtitle: '{country.upper()}',\n"
        f"    locationName: '{name}',\n"
        f"    locationCn: '{name}',\n"
        f"    center: {{ lat: {lat}, lng: {lng} }},\n"
        f"    pin: {{ lat: {lat}, lng: {lng} }},\n"
        "    skyColor: '#5B8DBF',\n"
        "    night: false,\n"
        "    peak: null,\n"
        "    waters: [],\n"
        f"    data: {req_id.replace('-', '_')},\n"
        "  },\n"
    )


def register_preset(presets_path, req_id, snippet):
    """Insert import + entry into presets.js. Idempotent: returns
    'already' if the id is registered, 'registered' after writing."""
    with open(presets_path) as f:
        text = f.read()
    ids, _ = parse_presets(text)
    if req_id in ids:
        return "already"
    import_line = f"import {req_id.replace('-', '_')} from './data/{req_id}.js';\n"
    import_matches = list(re.finditer(r"import\s+\w+\s+from\s+'\./data/[\w-]+\.js';\n", text))
    if not import_matches:
        raise ValueError("presets.js 里找不到 data import 锚点")
    at = import_matches[-1].end()
    text = text[:at] + import_line + text[at:]
    anchor = "];\n\nexport function getPreset"
    if text.count(anchor) != 1:
        raise ValueError("presets.js 里找不到预设数组结尾锚点")
    text = text.replace(anchor, snippet + anchor)
    with open(presets_path, "w") as f:
        f.write(text)
    return "registered"


# --- post-build validation ---

def load_data_file(path):
    with open(path) as f:
        text = f.read()
    text = re.sub(r"^export default\s*", "", text.strip())
    text = re.sub(r";\s*$", "", text)
    return json.loads(text)


def validate_data(path, center, pin, span=DEFAULT_SPAN, strict_bbox=False):
    """Validate one preset data file. Returns report dict with
    errors[] (must fix) and warnings[] (look, maybe fine)."""
    report = {"file": os.path.basename(path), "errors": [], "warnings": [], "counts": {}}
    if not os.path.exists(path):
        report["errors"].append("数据文件不存在")
        return report
    try:
        data = load_data_file(path)
    except Exception as e:
        report["errors"].append(f"数据文件解析失败：{e}")
        return report
    bbox = (data.get("properties") or {}).get("bbox")
    if not bbox or len(bbox) != 4:
        report["errors"].append("properties.bbox 缺失")
        return report
    report["bbox"] = bbox
    expected = bbox_for(center["lat"], center["lng"], span)
    if any(abs(a - b) > 1e-6 for a, b in zip(bbox, expected)):
        # Newly cut presets must match the window exactly; legacy
        # presets (dapeng wider, chongqing narrower) are deliberate.
        msg = f"bbox 与中心窗口不一致：{bbox} vs {expected}"
        (report["errors"] if strict_bbox else report["warnings"]).append(msg)
    for name, pt in (("center", center), ("pin", pin)):
        if not (bbox[0] <= pt["lng"] <= bbox[2] and bbox[1] <= pt["lat"] <= bbox[3]):
            report["errors"].append(f"{name} 不在 bbox 内")
    margin = 0.02
    bad_coords = 0
    for feat in data.get("features") or []:
        kind = (feat.get("properties") or {}).get("kind", "?")
        report["counts"][kind] = report["counts"].get(kind, 0) + 1
        coords = (feat.get("geometry") or {}).get("coordinates") or []
        if len(coords) < 2:
            bad_coords += 1
            continue
        for c in coords:
            if len(c) < 2 or not math.isfinite(c[0]) or not math.isfinite(c[1]) \
                    or not (bbox[0] - margin <= c[0] <= bbox[2] + margin) \
                    or not (bbox[1] - margin <= c[1] <= bbox[3] + margin):
                bad_coords += 1
                break
    if bad_coords:
        report["errors"].append(f"{bad_coords} 条线坐标异常（<2 点/非有限/超出 bbox+0.02）")
    linework = sum(report["counts"].get(k, 0) for k in ("major", "minor", "coast"))
    if linework == 0:
        report["errors"].append("无线稿（major/minor/coast 全空），不可渲染")
    if report["counts"].get("contour", 0) == 0:
        report["warnings"].append("无等高线：平原/海洋窗口可接受，否则走 DEM 流程 build_contours.py 补")
    report["ok"] = not report["errors"]
    return report


def write_report(report_dir, report):
    os.makedirs(report_dir, exist_ok=True)
    json_path = os.path.join(report_dir, "preset-build-report.json")
    with open(json_path, "w") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
    lines = [f"# 预设采集报告 {report['generatedAt']}", ""]
    for section in ("built", "validated", "skipped", "failed"):
        items = report.get(section) or []
        if not items:
            continue
        lines.append(f"## {section}（{len(items)}）")
        for it in items:
            if isinstance(it, dict):
                head = it.get("id") or it.get("label") or it.get("file") or "?"
                detail = it.get("reason") or ""
                counts = it.get("counts")
                if counts:
                    detail = " ".join(f"{k}={v}" for k, v in sorted(counts.items()))
                lines.append(f"- {head}" + (f"：{detail}" if detail else ""))
                for e in it.get("errors") or []:
                    lines.append(f"  - 错误：{e}")
                for w in it.get("warnings") or []:
                    lines.append(f"  - 警告：{w}")
            else:
                lines.append(f"- {it}")
        lines.append("")
    md_path = os.path.join(report_dir, "preset-build-report.md")
    with open(md_path, "w") as f:
        f.write("\n".join(lines))
    return json_path, md_path


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--requests", help="map-requests-export.json from the phone")
    ap.add_argument("--validate-only", action="store_true",
                    help="validate every existing preset, build nothing")
    ap.add_argument("--pbfdir", default="/tmp/mapphoto-pbf")
    ap.add_argument("--outdir", default=None, help="default: <repo>/lib/mapPhoto/data")
    ap.add_argument("--presets", default=None, help="default: <repo>/lib/mapPhoto/presets.js")
    ap.add_argument("--report-dir", default=None, help="default: scripts/")
    ap.add_argument("--snippets", default=None,
                    help="default: scripts/presets-to-add.md (appended, never overwritten)")
    ap.add_argument("--span", default="0.16,0.12")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--force", action="store_true", help="re-cut even if preset/data already exists")
    ap.add_argument("--no-register", action="store_true",
                    help="only append snippets to presets-to-add.md, do not edit presets.js")
    ap.add_argument("--clean-pbf", action="store_true", help="delete downloaded .pbf files when done")
    ap.add_argument("--pbf", default=None, help="force one .pbf for every request (skip region lookup)")
    args = ap.parse_args()

    here = os.path.dirname(os.path.abspath(__file__))
    repo = os.path.dirname(here)
    outdir = args.outdir or os.path.join(repo, "lib", "mapPhoto", "data")
    presets_path = args.presets or os.path.join(repo, "lib", "mapPhoto", "presets.js")
    report_dir = args.report_dir or here
    span = tuple(float(v) for v in args.span.split(","))
    report = {"generatedAt": datetime.datetime.now().isoformat(timespec="seconds"),
              "built": [], "validated": [], "skipped": [], "failed": []}

    with open(presets_path) as f:
        existing_ids, entries = parse_presets(f.read())
    existing_data = {os.path.splitext(fn)[0] for fn in os.listdir(outdir) if fn.endswith(".js")} \
        if os.path.isdir(outdir) else set()

    if args.validate_only:
        for e in entries:
            data_file = e["data_file"] or e["id"]
            r = validate_data(os.path.join(outdir, f"{data_file}.js"), e["center"], e["pin"], span)
            r["id"] = e["id"]
            report["validated"].append(r)
            status = "OK" if r["ok"] else "ERROR"
            print(f"{status} {e['id']}: {r['counts']}" +
                  (f" errors={r['errors']}" if r["errors"] else "") +
                  (f" warnings={r['warnings']}" if r["warnings"] else ""))
        jp, mp = write_report(report_dir, report)
        bad = [r for r in report["validated"] if not r["ok"]]
        print(f"validated={len(report['validated'])} errors={len(bad)} report={mp}")
        return 1 if bad else 0

    if not args.requests:
        ap.error("--requests is required unless --validate-only")
    with open(args.requests) as f:
        doc = json.load(f)
    # Export contract (lib/mapPhoto/pendingRequests.js
    # buildRequestsExport): {version: 1, exportedAt, requests:[{id,
    # center:{lat,lng}, label, requestedAt}]}. A bare list is the old
    # hand-written form and stays accepted; a newer version must fail
    # loudly here instead of being silently misread.
    if isinstance(doc, dict) and doc.get("version", 1) != 1:
        ap.error(f"unsupported requests export version: {doc.get('version')!r} (expected 1)")
    requests = doc.get("requests", doc if isinstance(doc, list) else [])
    if not requests:
        print("no pending requests in the file - nothing to do")
        return 0
    todo, skipped = prepare_requests(requests, existing_ids, existing_data, span, args.force)
    report["skipped"] = skipped
    for s in skipped:
        print(f"SKIP {s.get('id') or s.get('label')}: {s['reason']}")
    print(f"{len(requests)} pending request(s), {len(todo)} to build, {len(skipped)} skipped")
    os.makedirs(args.pbfdir, exist_ok=True)
    os.makedirs(outdir, exist_ok=True)

    snippets = []
    for item in todo:
        req_id, lat, lng, label = item["id"], item["lat"], item["lng"], item["label"]
        region = None if args.pbf else find_region(lat, lng)
        if not args.pbf and not region:
            print(f"SKIP {req_id} ({lat},{lng}): no Geofabrik region mapped - specify --pbf by hand")
            report["skipped"].append({"id": req_id, "reason": "无 Geofabrik 区域映射，需手工 --pbf"})
            continue
        pbf_path = args.pbf
        if not pbf_path:
            url = GEOFABRIK_BASE + region[5]
            fname = os.path.basename(region[5])
            pbf_path = os.path.join(args.pbfdir, fname)
            if not os.path.exists(pbf_path):
                if args.dry_run:
                    print(f"DRY {req_id}: would download {url}")
                    continue
                print(f"{req_id}: checking {url}")
                if not url_exists(url):
                    print(f"  SKIP: Geofabrik URL not found (sub-region may have moved): {url}")
                    report["skipped"].append({"id": req_id, "reason": f"Geofabrik URL 不存在：{url}"})
                    continue
                run(["curl", "-L", "-o", pbf_path, url])
            else:
                print(f"{req_id}: reusing {pbf_path}")
        if args.dry_run:
            print(f"DRY {req_id}: would cut {label or req_id} from {pbf_path}, "
                  f"register={not args.no_register}, then validate")
            continue
        print(f"{req_id}: cutting {label or req_id} ({lat},{lng}) span={args.span}")
        try:
            run([sys.executable, os.path.join(here, "extract_region.py"),
                 "--pbf", pbf_path, "--id", req_id, "--label", label,
                 "--center", f"{lat},{lng}", "--span", args.span,
                 "--outdir", outdir])
        except subprocess.CalledProcessError:
            print(f"  FAILED {req_id}")
            report["failed"].append({"id": req_id, "reason": "extract_region 切块失败"})
            continue
        snippet = preset_snippet(req_id, lat, lng, label, region)
        snippets.append(f"// {req_id} - {label} ({lat},{lng}), from {os.path.basename(pbf_path)}\n"
                        f"import {req_id.replace('-', '_')} from './data/{req_id}.js';\n" + snippet)
        registered = "snippet-only"
        if not args.no_register:
            try:
                registered = register_preset(presets_path, req_id, snippet)
            except ValueError as e:
                print(f"  REGISTER FAILED {req_id}: {e}")
                report["failed"].append({"id": req_id, "reason": f"注册进 presets.js 失败：{e}"})
                continue
        v = validate_data(os.path.join(outdir, f"{req_id}.js"),
                          {"lat": lat, "lng": lng}, {"lat": lat, "lng": lng}, span,
                          strict_bbox=True)
        v["id"] = req_id
        v["registered"] = registered
        report["built"].append(v)
        print(f"  {'OK' if v['ok'] else 'VALIDATION ERROR'} {req_id}: {v['counts']} "
              f"registered={registered}" +
              (f" errors={v['errors']}" if v["errors"] else "") +
              (f" warnings={v['warnings']}" if v["warnings"] else ""))
        if not v["ok"]:
            report["failed"].append({"id": req_id, "reason": "生成后校验失败：" + "；".join(v["errors"])})

    if snippets:
        # Append, never overwrite: presets-to-add.md also holds the P5
        # preparation notes.
        md = args.snippets or os.path.join(here, "presets-to-add.md")
        with open(md, "a") as f:
            f.write(f"\n\n# Preset entries built from phone requests {report['generatedAt']}\n\n")
            if args.no_register:
                f.write("Paste each entry into `lib/mapPhoto/presets.js` (and the import line at the top).\n\n")
            else:
                f.write("Already registered into `lib/mapPhoto/presets.js`; kept here as a record.\n\n")
            f.write("\n".join(snippets))
        print(f"appended preset snippets to {md}")
    if not args.dry_run:
        jp, mp = write_report(report_dir, report)
        print(f"report: {mp}")
    print(f"built={len(report['built'])} skipped={len(report['skipped'])} failed={len(report['failed'])}")
    if args.clean_pbf and not args.dry_run:
        for name in os.listdir(args.pbfdir):
            if name.endswith(".osm.pbf"):
                os.remove(os.path.join(args.pbfdir, name))
        print("cleaned downloaded .pbf files")
    return 1 if report["failed"] else 0


if __name__ == "__main__":
    sys.exit(main())
