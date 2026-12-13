"""德州地图照片预设构建管线的纯逻辑测试。"""
import importlib.util
from pathlib import Path
import tempfile
import unittest

HERE = Path(__file__).resolve().parent
SPEC = importlib.util.spec_from_file_location(
    "build_texas_cities", HERE / "build-texas-cities.py")
texas = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(texas)


class PbfPreflight(unittest.TestCase):
    def test_partial_file_reports_difference_and_is_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            config = [dict(texas.CONFIG[0], pbf="partial.pbf", expected=1000)]
            Path(tmp, "partial.pbf").write_bytes(b"x" * 500)
            ok, errors = texas.validate_pbf_sizes(config, tmp)
            self.assertFalse(ok)
            self.assertIn("比预期少 500 bytes", errors[0])
            self.assertIn("不完整", errors[0])


class CityConfiguration(unittest.TestCase):
    def test_city_fields_and_coordinates(self):
        texas.validate_config()
        self.assertEqual({c["id"] for c in texas.CONFIG},
                         {"houston", "austin", "brownsville"})
        self.assertEqual([(c["lat"], c["lng"]) for c in texas.CONFIG], [
            (29.7604, -95.3698), (30.2672, -97.7431), (25.9300, -97.4842)])
        self.assertTrue(all(c["country"] == "United States" and
                            c["country_en"] == "UNITED STATES" and
                            c["country_cn"] == "美国" for c in texas.CONFIG))
        self.assertTrue(all(c["contour"] == "flat" for c in texas.CONFIG))

    def test_invalid_config_fails(self):
        with self.assertRaisesRegex(ValueError, "重复"):
            texas.validate_config([dict(texas.CONFIG[0]), dict(texas.CONFIG[0])])
        with self.assertRaisesRegex(ValueError, "预期三个"):
            texas.validate_config(texas.CONFIG[:2])


class HemisphereAndWindows(unittest.TestCase):
    def test_texas_tiles_use_north_and_west(self):
        by_id = {c["id"]: c for c in texas.CONFIG}
        self.assertEqual(texas.tile_names(texas.bbox(by_id["houston"])),
                         ["N29_00_W096_00"])
        self.assertEqual(texas.tile_names(texas.bbox(by_id["austin"])),
                         ["N30_00_W098_00"])
        self.assertEqual(texas.tile_names(texas.bbox(by_id["brownsville"])),
                         ["N25_00_W098_00"])
        for city in texas.CONFIG:
            minx, miny, maxx, maxy = texas.bbox(city)
            self.assertLess(minx, city["lng"])
            self.assertGreater(maxx, city["lng"])
            self.assertLess(miny, city["lat"])
            self.assertGreater(maxy, city["lat"])


class Registration(unittest.TestCase):
    def test_registration_detection_is_exact_and_repeatable(self):
        text = "id: 'houston',\n"
        self.assertEqual(texas.registration_state(text, "houston"), "already")
        self.assertEqual(texas.registration_state(text, "houston-city"),
                         "needs-registration")
        self.assertEqual(texas.registration_state(text, "houston"), "already")


if __name__ == "__main__":
    unittest.main()
