#!/usr/bin/env python3
"""Build real contour lines for one Map Photo preset from gdal_contour output.

Pipeline (P4, mini = build machine):
  DEM tile(s) -> gdalbuildvrt -> gdalwarp -te (bbox + 0.02 deg margin)
  -> gdalinfo -stats -> gdal_fillnodata.py (if needed)
  -> gdal_contour -a elev -i <interval> -f GeoJSON -snodata <val>
  -> THIS SCRIPT -> merge into lib/mapPhoto/data/<id>.js

Usage:
  python3 build_contours.py --id cape-town --in raw/cape-town-raw.geojson \\
      --interval 25 --bbox 18.337,-34.004,18.497,-33.884 \\
      --datafile /Volumes/1T/wandernote/lib/mapPhoto/data/cape-town.js
  With --merge (default off): appends to the data file (idempotent: removes
  any existing kind=contour features first, never touches major/minor/coast).
  Without --merge: writes <id>-contours.geojson next to the input + prints stats.

Rules (plan p4-contour-plan-2026-12-05 SS2.2):
  - RDP tolerance 0.0001 deg (~11 m), pilot-calibrated.
  - Drop lines shorter than 50 m (building/canopy noise).
  - Drop elev == 0 (0 m line duplicates kind=coast).
  - Clip to the exact preset bbox (same as properties.bbox in the data file).
  - properties: {"kind":"contour","elev":<int metres>,"index":bool},
    index = elev % (5 * interval) == 0 (every 5th line is an index contour).
  - Coordinates round(x, 5), same as build_region.py.
"""
import argparse, json, math, os, sys

RDP_TOL = 0.0001
MIN_LEN_M = 50.0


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


def line_len_m(coords, mean_lat):
    kx = 111320.0 * math.cos(math.radians(mean_lat))
    ky = 110540.0
    total = 0.0
    for (x1, y1), (x2, y2) in zip(coords, coords[1:]):
        total += math.hypot((x2 - x1) * kx, (y2 - y1) * ky)
    return total


def clip_runs(coords, bbox):
    """Split a polyline into runs of points inside bbox (drop outside runs)."""
    minx, miny, maxx, maxy = bbox
    runs, cur = [], []
    for x, y in coords:
        if minx <= x <= maxx and miny <= y <= maxy:
            cur.append((x, y))
        else:
            if len(cur) >= 2:
                runs.append(cur)
            cur = []
    if len(cur) >= 2:
        runs.append(cur)
    return runs


def process(raw_path, interval, bbox, rdp_tol=RDP_TOL, min_len_m=MIN_LEN_M):
    with open(raw_path) as f:
        raw = json.load(f)
    feats, stats = [], {"in": 0, "zero": 0, "short": 0, "levels": set()}
    for f in raw.get("features", []):
        stats["in"] += 1
        elev = f.get("properties", {}).get("elev")
        if elev is None:
            continue
        elev = int(round(float(elev)))
        if elev == 0:
            stats["zero"] += 1
            continue
        geom = f.get("geometry", {})
        lines = []
        if geom.get("type") == "LineString":
            lines = [geom.get("coordinates", [])]
        elif geom.get("type") == "MultiLineString":
            lines = geom.get("coordinates", [])
        else:
            continue
        is_index = (elev % (5 * interval) == 0)
        for coords in lines:
            coords = [(float(x), float(y)) for x, y in coords]
            if len(coords) < 2:
                continue
            mean_lat = sum(y for _, y in coords) / len(coords)
            if line_len_m(coords, mean_lat) < min_len_m:
                stats["short"] += 1
                continue
            simp = rdp(coords, rdp_tol)
            if len(simp) < 2:
                continue
            for run in clip_runs(simp, bbox):
                if line_len_m(run, mean_lat) < min_len_m:
                    stats["short"] += 1
                    continue
                stats["levels"].add(elev)
                feats.append({
                    "type": "Feature",
                    "properties": {"kind": "contour", "elev": elev, "index": is_index},
                    "geometry": {"type": "LineString",
                                 "coordinates": [[round(x, 5), round(y, 5)] for x, y in run]},
                })
    return feats, stats


DEM_NOTE = (" Contours produced using Copernicus WorldDEM-30 "
            "\u00a9 DLR e.V. 2010-2014 and \u00a9 Airbus Defence and Space GmbH "
            "2014-2018 provided under COPERNICUS by the European Union and ESA; "
            "all rights reserved.")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--id", required=True)
    ap.add_argument("--in", dest="inp", required=True)
    ap.add_argument("--interval", type=int, required=True)
    ap.add_argument("--bbox", required=True, help="minLng,minLat,maxLng,maxLat")
    ap.add_argument("--datafile", default="")
    ap.add_argument("--merge", action="store_true")
    ap.add_argument("--rdp-tol", type=float, default=RDP_TOL,
                    help="RDP simplification tolerance in degrees (default 0.0001)")
    ap.add_argument("--min-len-m", type=float, default=MIN_LEN_M,
                    help="drop lines shorter than this many metres (default 50)")
    args = ap.parse_args()
    bbox = tuple(float(v) for v in args.bbox.split(","))
    feats, stats = process(args.inp, args.interval, bbox, args.rdp_tol, args.min_len_m)
    n_vert = sum(len(f["geometry"]["coordinates"]) for f in feats)
    print(f"{args.id}: raw={stats['in']} elev0_dropped={stats['zero']} "
          f"short_dropped={stats['short']} contour_features={len(feats)} "
          f"levels={len(stats['levels'])} "
          f"elev_range={min(stats['levels']) if stats['levels'] else None}"
          f"-{max(stats['levels']) if stats['levels'] else None} "
          f"vertices={n_vert} rdp={args.rdp_tol} minlen={args.min_len_m}")
    out_geo = {"type": "FeatureCollection",
               "properties": {"preset": args.id, "interval_m": args.interval},
               "features": feats}
    out_path = os.path.join(os.path.dirname(os.path.abspath(args.inp)),
                            f"{args.id}-contours.geojson")
    with open(out_path, "w") as f:
        json.dump(out_geo, f, ensure_ascii=False, separators=(",", ":"))
    print(f"  wrote {out_path} {os.path.getsize(out_path)} bytes")
    if not args.merge:
        return 0
    if not args.datafile:
        print("  --merge needs --datafile")
        return 2
    with open(args.datafile) as f:
        text = f.read()
    assert text.startswith("export default "), "unexpected data file format"
    data = json.loads(text[len("export default "):].rstrip().rstrip(";"))
    before = len(data["features"])
    data["features"] = [f for f in data["features"]
                        if f.get("properties", {}).get("kind") != "contour"]
    removed = before - len(data["features"])
    data["features"].extend(feats)
    src = data["properties"].get("source", "")
    if "Copernicus WorldDEM-30" not in src:
        data["properties"]["source"] = src + DEM_NOTE
    with open(args.datafile, "w") as f:
        f.write("export default ")
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
        f.write(";\n")
    print(f"  merged into {args.datafile}: removed_old_contour={removed} "
          f"added={len(feats)} total_features={len(data['features'])} "
          f"size={os.path.getsize(args.datafile)} bytes")
    return 0


if __name__ == "__main__":
    sys.exit(main())
