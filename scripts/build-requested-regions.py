#!/usr/bin/env python3
"""Build Map Photo regions for the phone's pending requests, in one go.

The phone keeps "申请采集此地" requests ONLY locally
(`wandernote-map-photo-cache/pending-requests.json`, never uploaded).
The editor can export them to `wandernote-map-photo/map-requests-export.json`;
copy that file to this machine (AirDrop / Files / USB) and run:

  python3 scripts/build-requested-regions.py \
      --requests /path/to/map-requests-export.json

For each request the script:
  1. works out which Geofabrik extract covers the coordinates (coarse
     bbox table below; a HEAD request checks the URL really exists
     before downloading - Geofabrik changes sub-region names sometimes),
  2. downloads that country's .osm.pbf once into --pbfdir (reused across
     requests; --clean-pbf deletes them afterwards),
  3. cuts the 0.16 x 0.12 deg window with scripts/extract_region.py
     (osmium, local, no API), writing lib/mapPhoto/data/<id>.js,
  4. prints the preset entry to paste into lib/mapPhoto/presets.js and
     appends all of them to scripts/presets-to-add.md.

Nothing is uploaded anywhere. OSM data, ODbL, (c) OpenStreetMap
contributors - the built .js files carry the same attribution line.

Prerequisites on the build machine: python3, osmium-tool
(`brew install osmium-tool`), curl, and enough disk for one country
extract at a time (China ~2.5 GB, France ~2 GB, Japan ~1 GB, most
others < 1 GB). Check `df -h` first - the Air is short on disk.
Use --dry-run to see what would happen without downloading anything.
"""
import argparse
import json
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


def slugify(label, lat, lng):
    s = re.sub(r"[^a-z0-9]+", "-", (label or "").lower()).strip("-")
    return s or f"req-{lat:.2f}-{lng:.2f}".replace(".", "p").replace("-", "m")


def find_region(lat, lng):
    for r in REGIONS:
        if r[1] <= lng <= r[3] and r[2] <= lat <= r[4]:
            return r
    return None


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


def preset_snippet(req_id, req, region):
    lat, lng = req["center"]["lat"], req["center"]["lng"]
    label = req.get("label") or req_id
    return (
        f"  {{\n"
        f"    id: '{req_id}',\n"
        f"    continent: '{region[7]}',\n"
        f"    country: '{region[6]}',\n"
        f"    cityEn: '{label.upper()}',\n"
        f"    cityCn: '{label}',\n"
        f"    short: '{label}',\n"
        f"    subtitle: '{region[6].upper()}',\n"
        f"    locationName: '{label}',\n"
        f"    locationCn: '{label}',\n"
        f"    center: {{ lat: {lat}, lng: {lng} }},\n"
        f"    pin: {{ lat: {lat}, lng: {lng} }},\n"
        f"    skyColor: '#5B8DBF',\n"
        f"    night: false,\n"
        f"    peak: null,\n"
        f"    waters: [],\n"
        f"    data: {req_id.replace('-', '_')},\n"
        f"  }},\n"
    )


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--requests", required=True, help="map-requests-export.json from the phone")
    ap.add_argument("--pbfdir", default="/tmp/mapphoto-pbf")
    ap.add_argument("--outdir", default=None, help="default: <repo>/lib/mapPhoto/data")
    ap.add_argument("--span", default="0.16,0.12")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--clean-pbf", action="store_true", help="delete downloaded .pbf files when done")
    ap.add_argument("--pbf", default=None, help="force one .pbf for every request (skip region lookup)")
    args = ap.parse_args()

    here = os.path.dirname(os.path.abspath(__file__))
    repo = os.path.dirname(here)
    outdir = args.outdir or os.path.join(repo, "lib", "mapPhoto", "data")
    with open(args.requests) as f:
        doc = json.load(f)
    requests = doc.get("requests", doc if isinstance(doc, list) else [])
    if not requests:
        print("no pending requests in the file - nothing to do")
        return 0
    print(f"{len(requests)} pending request(s)")
    os.makedirs(args.pbfdir, exist_ok=True)
    os.makedirs(outdir, exist_ok=True)

    done, skipped, failed = [], [], []
    snippets = []
    for req in requests:
        lat, lng = req["center"]["lat"], req["center"]["lng"]
        label = req.get("label") or ""
        req_id = slugify(label, lat, lng)
        region = None if args.pbf else find_region(lat, lng)
        if not args.pbf and not region:
            print(f"SKIP {req_id} ({lat},{lng}): no Geofabrik region mapped - specify --pbf by hand")
            skipped.append(req_id)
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
                    skipped.append(req_id)
                    continue
                run(["curl", "-L", "-o", pbf_path, url])
            else:
                print(f"{req_id}: reusing {pbf_path}")
        if args.dry_run:
            print(f"DRY {req_id}: would cut {label or req_id} from {pbf_path}")
            continue
        print(f"{req_id}: cutting {label or req_id} ({lat},{lng}) span={args.span}")
        try:
            run([sys.executable, os.path.join(here, "extract_region.py"),
                 "--pbf", pbf_path, "--id", req_id, "--label", label,
                 "--center", f"{lat},{lng}", "--span", args.span,
                 "--outdir", outdir])
            done.append(req_id)
            snippets.append(f"// {req_id} - {label} ({lat},{lng}), from {os.path.basename(pbf_path)}\n"
                            f"import {req_id.replace('-', '_')} from './data/{req_id}.js';\n"
                            + preset_snippet(req_id, req, region or ("", 0, 0, 0, 0, "", "", "")))
        except subprocess.CalledProcessError:
            print(f"  FAILED {req_id}")
            failed.append(req_id)

    if snippets:
        md = os.path.join(here, "presets-to-add.md")
        with open(md, "w") as f:
            f.write("# Preset entries built from phone requests\n\n")
            f.write("Paste each entry into `lib/mapPhoto/presets.js` (and the import line at the top).\n\n")
            f.write("\n".join(snippets))
        print(f"wrote preset snippets to {md}")
    print(f"done={len(done)} skipped={len(skipped)} failed={len(failed)}")
    if args.clean_pbf and not args.dry_run:
        for name in os.listdir(args.pbfdir):
            if name.endswith(".osm.pbf"):
                os.remove(os.path.join(args.pbfdir, name))
        print("cleaned downloaded .pbf files")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
