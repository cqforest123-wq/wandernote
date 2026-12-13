#!/usr/bin/env python3
"""Tests for scripts/build-requested-regions.py (preset collection).

Run: python3 -m unittest scripts.test_build_requested_regions
 or: python3 scripts/test_build_requested_regions.py

Covers request validation/dedup, presets.js registration, data-file
validation, and a one-click end-to-end cut from a synthetic tiny
.osm.pbf (osmium converts the fixture XML) - no downloads.
"""
import importlib.util
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location(
    "build_requested", os.path.join(HERE, "build-requested-regions.py"))
br = importlib.util.module_from_spec(spec)
spec.loader.exec_module(br)

PRESETS_FIXTURE = """import paris from './data/paris.js';

export const MAP_PHOTO_PRESETS = [
  {
    id: 'paris',
    center: { lat: 48.8566, lng: 2.3522 },
    pin: { lat: 48.8566, lng: 2.3522 },
    data: paris,
  },
];

export function getPreset(id) {
  return MAP_PHOTO_PRESETS.find((p) => p.id === id) || MAP_PHOTO_PRESETS[0];
}
"""


def write_data(path, bbox, features):
    doc = {"type": "FeatureCollection",
           "properties": {"preset": "x", "bbox": bbox},
           "features": features}
    with open(path, "w") as f:
        f.write("export default " + json.dumps(doc) + ";\n")


def line(kind, coords):
    return {"type": "Feature", "properties": {"kind": kind},
            "geometry": {"type": "LineString", "coordinates": coords}}


class ValidateRequest(unittest.TestCase):
    def test_good(self):
        self.assertEqual(
            br.validate_request({"center": {"lat": 29.56, "lng": 106.55}, "label": "CQ"}),
            (29.56, 106.55, "CQ"))

    def test_bad(self):
        for req in [{}, {"center": None}, {"center": {"lat": "x", "lng": 1}},
                    {"center": {"lat": 91, "lng": 1}}, {"center": {"lat": 1, "lng": 181}},
                    {"center": {"lat": 89.99, "lng": 1}},
                    {"center": {"lat": 1, "lng": 179.99}},
                    {"center": {"lat": True, "lng": 1}}]:
            with self.assertRaises(ValueError, msg=str(req)):
                br.validate_request(req)


class PrepareRequests(unittest.TestCase):
    def test_dedupe_and_skip(self):
        reqs = [
            {"center": {"lat": 29.563, "lng": 106.554}, "label": "Alpha"},
            {"center": {"lat": 29.561, "lng": 106.552}, "label": "Alpha Two"},  # 0.01 dup
            {"center": {"lat": 30.0, "lng": 107.0}, "label": "Alpha"},          # slug dup
            {"center": {"lat": 999, "lng": 0}, "label": "Bad"},
            {"center": {"lat": 48.8566, "lng": 2.3522}, "label": "Paris"},      # existing
            {"center": {"lat": 35.68, "lng": 139.69}, "label": "Tokyo Bay"},
        ]
        todo, skipped = br.prepare_requests(reqs, {"paris"}, {"paris"})
        self.assertEqual([t["id"] for t in todo], ["alpha", "tokyo-bay"])
        self.assertEqual(len(skipped), 4)

    def test_force_recuts_existing(self):
        reqs = [{"center": {"lat": 48.8566, "lng": 2.3522}, "label": "Paris"}]
        todo, skipped = br.prepare_requests(reqs, {"paris"}, {"paris"}, force=True)
        self.assertEqual([t["id"] for t in todo], ["paris"])
        self.assertEqual(skipped, [])


class Register(unittest.TestCase):
    def test_register_and_idempotent(self):
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "presets.js")
            with open(path, "w") as f:
                f.write(PRESETS_FIXTURE)
            snippet = br.preset_snippet("alpha", 29.56, 106.55, "Alpha",
                                        ("china", 0, 0, 0, 0, "", "China", "Asia"))
            self.assertEqual(br.register_preset(path, "alpha", snippet), "registered")
            self.assertEqual(br.register_preset(path, "alpha", snippet), "already")
            ids, entries = br.parse_presets(open(path).read())
            self.assertEqual(ids, {"paris", "alpha"})
            alpha = [e for e in entries if e["id"] == "alpha"][0]
            self.assertEqual(alpha["data_file"], "alpha")
            self.assertEqual(alpha["pin"], {"lat": 29.56, "lng": 106.55})


class ValidateData(unittest.TestCase):
    def test_ok_with_contour_warning(self):
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "alpha.js")
            bbox = br.bbox_for(29.56, 106.55)
            write_data(path, bbox, [line("major", [[106.5, 29.52], [106.6, 29.6]])])
            r = br.validate_data(path, {"lat": 29.56, "lng": 106.55},
                                 {"lat": 29.56, "lng": 106.55}, strict_bbox=True)
            self.assertTrue(r["ok"], r)
            self.assertEqual(len(r["warnings"]), 1)  # no contours

    def test_pin_outside_and_bad_coords(self):
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "alpha.js")
            bbox = br.bbox_for(29.56, 106.55)
            write_data(path, bbox, [line("major", [[100.0, 20.0], [100.1, 20.1]])])
            r = br.validate_data(path, {"lat": 29.56, "lng": 106.55},
                                 {"lat": 30.5, "lng": 106.55})
            self.assertFalse(r["ok"])
            self.assertTrue(any("pin" in e for e in r["errors"]))


class OneClick(unittest.TestCase):
    """Todo JSON -> cut -> register -> validate -> report, offline."""

    def test_end_to_end_synthetic_pbf(self):
        osmium = shutil.which("osmium") or "/opt/homebrew/bin/osmium"
        if not os.path.exists(osmium):
            self.skipTest("osmium not available")
        with tempfile.TemporaryDirectory() as d:
            # Tiny OSM fixture around (29.56, 106.55): a primary road,
            # a residential road and a coastline.
            nodes = []
            nid = 1
            def node(lat, lng):
                nonlocal nid
                nodes.append(f'<node id="{nid}" lat="{lat}" lon="{lng}"/>')
                nid += 1
                return nid - 1
            a, b = node(29.52, 106.50), node(29.60, 106.60)
            c, e = node(29.53, 106.60), node(29.59, 106.50)
            g, h = node(29.51, 106.48), node(29.61, 106.48)
            osm = f"""<?xml version="1.0" encoding="UTF-8"?>
<osm version="0.6" generator="fixture">{''.join(nodes)}
<way id="101"><nd ref="{a}"/><nd ref="{b}"/><tag k="highway" v="primary"/></way>
<way id="102"><nd ref="{c}"/><nd ref="{e}"/><tag k="highway" v="residential"/></way>
<way id="103"><nd ref="{g}"/><nd ref="{h}"/><tag k="natural" v="coastline"/></way>
</osm>"""
            osm_path = os.path.join(d, "fixture.osm")
            pbf_path = os.path.join(d, "fixture.osm.pbf")
            with open(osm_path, "w") as f:
                f.write(osm)
            subprocess.run([osmium, "cat", osm_path, "-o", pbf_path, "--overwrite"],
                           check=True, capture_output=True)
            outdir = os.path.join(d, "data"); os.makedirs(outdir)
            presets = os.path.join(d, "presets.js")
            with open(presets, "w") as f:
                f.write(PRESETS_FIXTURE)
            requests = os.path.join(d, "map-requests-export.json")
            with open(requests, "w") as f:
                json.dump({"version": 1, "requests": [
                    {"center": {"lat": 29.56, "lng": 106.55}, "label": "Alpha Town"},
                    {"center": {"lat": 29.561, "lng": 106.552}, "label": "Dup"},
                    {"center": {"lat": 999, "lng": 0}, "label": "Bad"},
                ]}, f)
            report_dir = os.path.join(d, "report")
            r = subprocess.run(
                [sys.executable, os.path.join(HERE, "build-requested-regions.py"),
                 "--requests", requests, "--pbf", pbf_path,
                 "--outdir", outdir, "--presets", presets,
                 "--report-dir", report_dir, "--pbfdir", d,
                 "--snippets", os.path.join(d, "presets-to-add.md")],
                capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            self.assertTrue(os.path.exists(os.path.join(outdir, "alpha-town.js")))
            ids, _ = br.parse_presets(open(presets).read())
            self.assertIn("alpha-town", ids)
            report = json.load(open(os.path.join(report_dir, "preset-build-report.json")))
            self.assertEqual(len(report["built"]), 1)
            self.assertTrue(report["built"][0]["ok"], report["built"][0])
            self.assertGreaterEqual(report["built"][0]["counts"].get("major", 0), 1)
            self.assertEqual(len(report["skipped"]), 2)
            self.assertTrue(os.path.exists(os.path.join(report_dir, "preset-build-report.md")))


class ExportContract(unittest.TestCase):
    def test_js_export_shape_and_version_guard(self):
        # Exact shape lib/mapPhoto/pendingRequests.js buildRequestsExport
        # emits (pinned on the JS side in mapPhotoPendingTests.mjs).
        doc = {"version": 1, "exportedAt": "2026-12-13T00:00:00.000Z", "requests": [
            {"id": "29.56,106.55", "center": {"lat": 29.56, "lng": 106.55},
             "label": "Alpha Town", "requestedAt": 123},
        ]}
        todo, skipped = br.prepare_requests(doc["requests"], set(), set())
        self.assertEqual([x["id"] for x in todo], ["alpha-town"])
        self.assertEqual(skipped, [])
        # A future export version fails loudly, never silently misread.
        with tempfile.TemporaryDirectory() as d:
            bad = os.path.join(d, "map-requests-export.json")
            with open(bad, "w") as f:
                json.dump({"version": 2, "requests": doc["requests"]}, f)
            r = subprocess.run(
                [sys.executable, os.path.join(HERE, "build-requested-regions.py"),
                 "--requests", bad], capture_output=True, text=True)
            self.assertNotEqual(r.returncode, 0)
            self.assertIn("unsupported requests export version", r.stderr)


class FindRegion(unittest.TestCase):
    def test_europe_cities_map_to_own_country(self):
        # Overlapping coarse boxes must not steal neighbouring cities.
        cases = {
            "italy": [(41.9028, 12.4964), (45.8081, 9.0852), (45.4642, 9.19)],
            "switzerland": [(47.3769, 8.5417), (46.2044, 6.1432)],
            "liechtenstein": [(47.141, 9.5209)],
            "belgium": [(50.8503, 4.3517)],
            "luxembourg": [(49.6116, 6.1319)],
            "netherlands": [(52.3676, 4.9041)],
            "germany": [(50.9375, 6.9603), (48.1351, 11.582)],
            "denmark": [(55.6761, 12.5683)],
            "finland": [(60.1699, 24.9384)],
            "france": [(48.8566, 2.3522)],
        }
        for name, pts in cases.items():
            for lat, lng in pts:
                self.assertEqual(br.find_region(lat, lng)[0], name, (lat, lng))

if __name__ == "__main__":
    unittest.main(verbosity=2)
