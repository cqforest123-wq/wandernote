#!/usr/bin/env python3
"""Build a bundled Map Photo region on the build machine (Air/VM).

Why a build machine, not the phone: the OSM API map call returns EVERY
node in the box (buildings, POIs, addresses - not just roads). Measured
2026-12-01: a 0.02 x 0.015 deg Christchurch slice is already ~15 MB raw,
a 0.04 x 0.03 deg slice returns 400 there, and bursts trigger 429.
A phone cannot practically fetch + parse hundreds of MB per city.
Overpass is unusable from here (406 on overpass-api.de from VM and Air,
mirrors time out). So: build once here, bundle the ~100-400 KB result
into the app; the phone then renders it offline forever.

Sources (fetched once, on the build machine - NOT at app runtime):
  - OpenStreetMap data via api.openstreetmap.org (ODbL, attribution:
    (c) OpenStreetMap contributors). Only highway=* ways and
    natural=coastline ways are kept.
  - Coastline cross-checked against Natural Earth 10m (public domain).
App runtime never contacts any tile server, account, or database.

Usage:
  python3 build_region.py --id christchurch --label "Christchurch" \
      --center -43.53,172.64 --span 0.16,0.12 \
      --outdir /Users/litao/Developer/wandernote-watch/lib/mapPhoto/data
Output: <id>.js (export default <GeoJSON>) in outdir.
Then add a preset entry to lib/mapPhoto/presets.js by hand (see README).
"""
import argparse, json, math, os, sys, time, urllib.request, xml.etree.ElementTree as ET

OSM_API = "https://api.openstreetmap.org/api/0.6/map?bbox={:.5f},{:.5f},{:.5f},{:.5f}"
MAJOR = {"motorway", "trunk", "primary", "secondary", "tertiary"}
MINOR = {"unclassified", "residential", "living_street"}
KEEP_HIGHWAY = MAJOR | MINOR
SLICE_LNG = 0.04
SLICE_LAT = 0.03


def fetch_slice(minlng, minlat, maxlng, maxlat, out_path, depth=0):
    if os.path.exists(out_path) and os.path.getsize(out_path) > 1000:
        print(f"  reuse {out_path}")
        return [out_path]
    url = OSM_API.format(minlng, minlat, maxlng, maxlat)
    print(f"  GET {url}")
    req = urllib.request.Request(url, headers={"User-Agent": "WanderNote-map-photo-builder/1.0 (local build, contact predestina@muse.ai)"})
    data = None
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                data = r.read()
            break
        except Exception as e:
            msg = str(e)
            if "429" in msg and attempt < 3:
                wait = 10 * (attempt + 1)
                print(f"  429 rate limited, waiting {wait}s")
                time.sleep(wait)
                continue
            if "400" in msg and depth < 3 and (maxlng - minlng) > 0.01 and (maxlat - minlat) > 0.01:
                print(f"  400 too many nodes, splitting {out_path}")
                midlng, midlat = (minlng + maxlng) / 2, (minlat + maxlat) / 2
                paths = []
                for j, (a, b, c, d) in enumerate([
                    (minlng, minlat, midlng, midlat), (midlng, minlat, maxlng, midlat),
                    (minlng, midlat, midlng, maxlat), (midlng, midlat, maxlng, maxlat),
                ]):
                    paths += fetch_slice(a, b, c, d, out_path.replace(".osm", f"-q{j}.osm"), depth + 1)
                return paths
            if "400" in msg:
                print(f"  400 at max depth, skipping slice {out_path}")
                return []
            # Transient network error (timeout, reset, IncompleteRead, ...):
            # retry the same URL with backoff instead of aborting the build.
            if attempt < 3:
                wait = 10 * (attempt + 1)
                print(f"  transient error ({msg[:80]}), retrying in {wait}s")
                time.sleep(wait)
                continue
            raise
    if data is None:
        raise RuntimeError(f"failed to fetch {url}")
    with open(out_path, "wb") as f:
        f.write(data)
    print(f"  -> {len(data)} bytes")
    time.sleep(1)
    return [out_path]


def rdp(points, tol):
    if len(points) <= 2:
        return points
    def perp_dist(p, a, b):
        ax, ay, bx, by, px, py = a[0], a[1], b[0], b[1], p[0], p[1]
        dx, dy = bx - ax, by - ay
        if dx == 0 and dy == 0:
            return math.hypot(px - ax, py - ay)
        t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
        return math.hypot(px - (ax + t * dx), py - (ay + t * dy))
    def rec(pts):
        if len(pts) <= 2:
            return pts
        dmax, idx = 0.0, 0
        for i in range(1, len(pts) - 1):
            d = perp_dist(pts[i], pts[0], pts[-1])
            if d > dmax:
                dmax, idx = d, i
        if dmax > tol:
            return rec(pts[:idx + 1])[:-1] + rec(pts[idx:])
        return [pts[0], pts[-1]]
    return rec(points)


def parse_osm(path, minlng, minlat, maxlng, maxlat):
    nodes = {}
    features = []
    tree = ET.parse(path)
    root = tree.getroot()
    for n in root.findall("node"):
        try:
            nodes[n.get("id")] = (float(n.get("lon")), float(n.get("lat")))
        except (TypeError, ValueError):
            continue
    for w in root.findall("way"):
        tags = {t.get("k"): t.get("v") for t in w.findall("tag")}
        pts = [nodes[nd.get("ref")] for nd in w.findall("nd") if nd.get("ref") in nodes]
        pts = [(lng, lat) for lng, lat in pts if minlng <= lng <= maxlng and minlat <= lat <= maxlat]
        ded = [pts[0]] if pts else []
        for p in pts[1:]:
            if p != ded[-1]:
                ded.append(p)
        if len(ded) < 2:
            continue
        if tags.get("natural") == "coastline":
            kind, tol = "coast", 0.0006
        elif tags.get("highway") in MAJOR:
            kind, tol = "major", 0.0005
        elif tags.get("highway") in MINOR:
            kind, tol = "minor", 0.0009
        else:
            continue
        simp = rdp(ded, tol)
        if len(simp) < 2:
            continue
        features.append({
            "type": "Feature",
            "properties": {"kind": kind, "name": tags.get("name", ""), "highway": tags.get("highway", "")},
            "geometry": {"type": "LineString", "coordinates": [[round(x, 5), round(y, 5)] for x, y in simp]},
        })
    return features


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--id", required=True)
    ap.add_argument("--label", default="")
    ap.add_argument("--center", required=True, help="lat,lng")
    ap.add_argument("--span", default="0.16,0.12", help="lng,lat degrees")
    ap.add_argument("--outdir", required=True)
    ap.add_argument("--tmpdir", default="/tmp/mapphoto-osm")
    ap.add_argument("--extra-minor", default="",
                    help="comma-separated extra highway=* values kept as minor for THIS run only (e.g. track); highway=path is never kept")
    args = ap.parse_args()
    # Kilimanjaro 2026-12-05, plan (a): --extra-minor track keeps the 12
    # highway=track mountain access tracks as minor for this run only.
    # highway=path (138 hiking trails) is still NOT kept, so trails are
    # not drawn as roads. No other preset is re-cut with this flag.
    global MINOR
    if args.extra_minor:
        MINOR = MINOR | {v.strip() for v in args.extra_minor.split(",") if v.strip()}
        print(f"  extra-minor highway values, this run only: {args.extra_minor}")
    clat, clng = (float(v) for v in args.center.split(","))
    span_lng, span_lat = (float(v) for v in args.span.split(","))
    minlng, minlat = clng - span_lng / 2, clat - span_lat / 2
    maxlng, maxlat = clng + span_lng / 2, clat + span_lat / 2
    os.makedirs(args.outdir, exist_ok=True)
    os.makedirs(args.tmpdir, exist_ok=True)
    cols = max(1, math.ceil(span_lng / SLICE_LNG))
    rows = max(1, math.ceil(span_lat / SLICE_LAT))
    slices = []
    for r in range(rows):
        for c in range(cols):
            slices.append((
                minlng + span_lng * c / cols, minlat + span_lat * r / rows,
                minlng + span_lng * (c + 1) / cols, minlat + span_lat * (r + 1) / rows,
            ))
    print(f"{args.id}: bbox=({minlng:.4f},{minlat:.4f},{maxlng:.4f},{maxlat:.4f}) slices={len(slices)}")
    all_feats, seen = [], set()
    for i, (a, b, c, d) in enumerate(slices):
        path = os.path.join(args.tmpdir, f"{args.id}-{i}.osm")
        for p in fetch_slice(a, b, c, d, path):
            feats = parse_osm(p, a, b, c, d)
            for f in feats:
                key = (f["properties"]["kind"], tuple(map(tuple, f["geometry"]["coordinates"])))
                if key in seen:
                    continue
                seen.add(key)
                all_feats.append(f)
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
