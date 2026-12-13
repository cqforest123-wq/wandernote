"""赫尔辛基与瓦加地图照片构建脚本的纯逻辑测试。"""
import importlib.util
from pathlib import Path
import tempfile
import unittest

HERE = Path(__file__).resolve().parent
SPEC = importlib.util.spec_from_file_location(
    "build_may_faroe", HERE / "build-may-faroe-cities.py")
may_faroe = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(may_faroe)


class PbfSizeValidation(unittest.TestCase):
    def test_missing_and_incomplete_are_reported(self):
        with tempfile.TemporaryDirectory() as tmp:
            config = [{"pbf": "missing.pbf", "expected": 1000},
                      {"pbf": "partial.pbf", "expected": 1000}]
            Path(tmp, "partial.pbf").write_bytes(b"x" * 500)
            ok, errors = may_faroe.validate_pbf_sizes(config, tmp)
            self.assertFalse(ok)
            self.assertEqual(len(errors), 2)
            self.assertIn("文件不存在", errors[0])
            self.assertIn("至少还差 400 bytes", errors[1])

    def test_accepts_size_within_ten_percent(self):
        with tempfile.TemporaryDirectory() as tmp:
            Path(tmp, "complete.pbf").write_bytes(b"x" * 900)
            self.assertEqual(may_faroe.validate_pbf_sizes(
                [{"pbf": "complete.pbf", "expected": 1000}], tmp), (True, []))


class CityConfiguration(unittest.TestCase):
    def test_city_fields_and_ids(self):
        may_faroe.validate_config()
        self.assertEqual({city["id"] for city in may_faroe.CONFIG}, {"helsinki", "vagar"})
        vagar = next(city for city in may_faroe.CONFIG if city["id"] == "vagar")
        self.assertEqual(vagar["name"], "Vágar")
        self.assertEqual(vagar["city_cn"], "瓦加")
        self.assertEqual(vagar["contour"], "mountain")

    def test_invalid_config_fails(self):
        with self.assertRaisesRegex(ValueError, "重复"):
            may_faroe.validate_config([dict(may_faroe.CONFIG[0]), dict(may_faroe.CONFIG[0])])


class RegistrationIdempotency(unittest.TestCase):
    def test_detects_exact_registered_id(self):
        text = "id: 'vagar',\n"
        self.assertEqual(may_faroe.registration_state(text, "vagar"), "already")
        self.assertEqual(may_faroe.registration_state(text, "vagario"), "needs-registration")


class ContourProfiles(unittest.TestCase):
    def test_flat_and_mountain_parameters(self):
        self.assertEqual(may_faroe.CONTOUR_PROFILES["flat"],
                         {"interval": 20, "rdp_tol": 0.0003, "min_len_m": 200})
        self.assertEqual(may_faroe.CONTOUR_PROFILES["mountain"],
                         {"interval": 50, "rdp_tol": 0.0001, "min_len_m": 50})


if __name__ == "__main__":
    unittest.main()
