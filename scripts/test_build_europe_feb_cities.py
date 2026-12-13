#!/usr/bin/env python3
"""Pure logic tests for build-europe-feb-cities.py."""
import importlib.util
from pathlib import Path
import tempfile
import unittest

HERE = Path(__file__).resolve().parent
SPEC = importlib.util.spec_from_file_location("build_europe_feb", HERE / "build-europe-feb-cities.py")
feb = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(feb)


class PbfSizeValidation(unittest.TestCase):
    def test_accepts_within_ten_percent(self):
        with tempfile.TemporaryDirectory() as tmp:
            city = {"pbf": "sample.pbf", "expected": 1000}
            Path(tmp, "sample.pbf").write_bytes(b"x" * 900)
            self.assertEqual(feb.validate_pbf_sizes([city], tmp), (True, []))

    def test_reports_missing_and_incomplete_with_deficit(self):
        with tempfile.TemporaryDirectory() as tmp:
            configs = [{"pbf": "missing.pbf", "expected": 1000},
                       {"pbf": "partial.pbf", "expected": 1000}]
            Path(tmp, "partial.pbf").write_bytes(b"x" * 500)
            ok, errors = feb.validate_pbf_sizes(configs, tmp)
            self.assertFalse(ok)
            self.assertEqual(len(errors), 2)
            self.assertIn("文件不存在", errors[0])
            self.assertIn("至少还差 400 bytes", errors[1])

    def test_rejects_oversized_mismatch(self):
        with tempfile.TemporaryDirectory() as tmp:
            Path(tmp, "sample.pbf").write_bytes(b"x" * 1200)
            ok, errors = feb.validate_pbf_sizes([{"pbf": "sample.pbf", "expected": 1000}], tmp)
            self.assertFalse(ok)
            self.assertIn("超出允许范围上限", errors[0])


class CityConfiguration(unittest.TestCase):
    def test_five_city_config_is_complete_and_unique(self):
        feb.validate_config()
        self.assertEqual({c["id"] for c in feb.CONFIG},
                         {"brussels", "amsterdam", "cologne", "frankfurt", "munich"})

    def test_invalid_config_fails(self):
        with self.assertRaisesRegex(ValueError, "duplicate"):
            feb.validate_config([dict(feb.CONFIG[0]), dict(feb.CONFIG[0]), *feb.CONFIG[2:]])


class RegistrationIdempotency(unittest.TestCase):
    def test_detects_registered_city_only(self):
        text = "id: 'rome',\n"
        self.assertEqual(feb.registration_state(text, "rome"), "already")
        self.assertEqual(feb.registration_state(text, "romeo"), "needs-registration")


if __name__ == "__main__":
    unittest.main()
