#!/usr/bin/env python3
"""Cut a Map Photo region out of a LOCAL Geofabrik .osm.pbf extract.

This is the reliable "global" path for Map Photo, and the one to use for
dense cities. The phone's on-demand OSM API download cannot do this:
measured 2026-12-01, a 0.02 x 0.015 deg Christchurch slice is already
~15 MB of raw XML, a 0.04 x 0.03 deg slice returns 400, and bursts
trigger 429; Overpass returns 406 from here. A Geofabrik country extract
(e.g. new-zealand-latest.osm.pbf, ~400 MB) is downloaded ONCE on the Air,
then any city bbox is cut out locally in seconds with osmium - no API
calls, no rate limits, no 400s.

Prerequisites on the Air: osmium-tool (`brew install osmium-tool`),
and a Geofabrik extract, e.g.:
  curl -L -o /tmp/nz-latest.osm.pbf \
    https://download.geofabrik.de/australia-oceania/new-zealand/new-zealand-latest.osm.pbf
  curl -L -o /tmp/faroe-latest.osm.pbf \
    https://download.geofabrik.de/europe/faroe-islands-latest.osm.pbf

Usage:
  python3 extract_region.py --pbf /tmp/faroe-latest.osm.pbf \
      --id torshavn --label "Torshavn" --center 62.01,-6.77 \
      --span 0.16,0.12 \
      --outdir /Users/litao/Developer/wandernote-watch/lib/mapPhoto/data
Output: <id>.js (export default <GeoJSON>). Then add one preset entry to
lib/mapPhoto/presets.js by hand (see README).
"""
import argparse, json, os, shutil, subprocess, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_region
from build_region import parse_osm


def find_osmium():
    for cand in (shutil.which("osmium"), "/opt/homebrew/bin/osmium", "osmium"):
        if cand and os.path.exists(cand):
            return cand
    return "osmium"


def run(cmd):
    print("  $ " + " ".join(cmd))
    subprocess.run(cmd, check=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--pbf", required=True)
    ap.add_argument("--id", required=True)
    ap.add_argument("--label", default="")
    ap.add_argument("--center", required=True, help="lat,lng")
    ap.add_argument("--span", default="0.16,0.12", help="lng,lat degrees")
    ap.add_argument("--outdir", required=True)
    ap.add_argument("--tmpdir", default="/tmp/mapphoto-extract")
    ap.add_argument("--extra-minor", default="",
                    help="comma-separated extra highway=* values kept as minor for THIS run only (e.g. track); highway=path is never kept")
    args = ap.parse_args()
    # Kilimanjaro 2026-12-05, plan (a): --extra-minor track keeps the 12
    # highway=track mountain access tracks as minor for this run only.
    # highway=path (138 hiking trails) is still NOT kept. parse_osm reads
    # build_region.MINOR at call time, so mutating it here applies.
    if args.extra_minor:
        build_region.MINOR = build_region.MINOR | {v.strip() for v in args.extra_minor.split(",") if v.strip()}
        print(f"  extra-minor highway values, this run only: {args.extra_minor}")
    clat, clng = (float(v) for v in args.center.split(","))
    span_lng, span_lat = (float(v) for v in args.span.split(","))
    minlng, minlat = clng - span_lng / 2, clat - span_lat / 2
    maxlng, maxlat = clng + span_lng / 2, clat + span_lat / 2
    osmium = find_osmium()
    os.makedirs(args.outdir, exist_ok=True)
    os.makedirs(args.tmpdir, exist_ok=True)
    extract_pbf = os.path.join(args.tmpdir, f"{args.id}-extract.osm.pbf")
    extract_osm = os.path.join(args.tmpdir, f"{args.id}.osm")
    print(f"{args.id}: bbox=({minlng:.4f},{minlat:.4f},{maxlng:.4f},{maxlat:.4f})")
    filt_pbf = os.path.join(args.tmpdir, f"{args.id}-filtered.osm.pbf")
    run([osmium, "extract", "-b", f"{minlng},{minlat},{maxlng},{maxlat}",
         args.pbf, "-o", extract_pbf, "--overwrite"])
    # Tags-filter first: raw bbox XML is mostly non-road data and
    # ElementTree-parsing it whole OOM-kills the builder on dense cities.
    run([osmium, "tags-filter", extract_pbf, "w/highway", "w/natural=coastline",
         "-o", filt_pbf, "--overwrite"])
    run([osmium, "cat", filt_pbf, "-f", "osm", "-o", extract_osm, "--overwrite"])
    all_feats = parse_osm(extract_osm, minlng, minlat, maxlng, maxlat)
    minors = [f for f in all_feats if f["properties"]["kind"] == "minor"]
    if len(minors) > 1200:
        def _len(f):
            co = f["geometry"]["coordinates"]
            return sum(((co[i + 1][0] - co[i][0]) ** 2 + (co[i + 1][1] - co[i][1]) ** 2) ** 0.5 for i in range(len(co) - 1))
        minors.sort(key=_len, reverse=True)
        keep = {id(f) for f in minors[:1200]}
        all_feats = [f for f in all_feats if f["properties"]["kind"] != "minor" or id(f) in keep]
        print(f"  thinned minor {len(minors)} -> 1200")
    counts = {}
    for f in all_feats:
        counts[f["properties"]["kind"]] = counts.get(f["properties"]["kind"], 0) + 1
    print(f"{args.id}: {counts} total={len(all_feats)}")
    if not all_feats:
        print("  NO FEATURES - nothing written")
        return 1
    out = {
        "type": "FeatureCollection",
        "properties": {
            "preset": args.id,
            "label": args.label,
            "bbox": [minlng, minlat, maxlng, maxlat],
            "source": "OpenStreetMap data (c) OpenStreetMap contributors, ODbL; coastline cross-checked with Natural Earth 10m (public domain). Simplified on build machine; no tiles, no network at runtime.",
            "attribution": "(c) OpenStreetMap contributors",
        },
        "features": all_feats,
    }
    op = os.path.join(args.outdir, f"{args.id}.js")
    with open(op, "w") as f:
        f.write("export default ")
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
        f.write(";\n")
    print(f"  wrote {op} {os.path.getsize(op)} bytes")
    return 0


if __name__ == "__main__":
    sys.exit(main())
