"""新西兰地图照片预设构建脚本的纯逻辑测试。"""
import importlib.util
from pathlib import Path
import tempfile
import unittest

HERE = Path(__file__).resolve().parent
SPEC = importlib.util.spec_from_file_location(
    "build_nz_cities", HERE / "build-nz-cities.py")
nz = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(nz)


class PbfSizeValidation(unittest.TestCase):
    def test_missing_and_incomplete_are_reported(self):
        with tempfile.TemporaryDirectory() as tmp:
            config = [{"pbf": "missing.pbf", "expected": 1000},
                      {"pbf": "partial.pbf", "expected": 1000}]
            Path(tmp, "partial.pbf").write_bytes(b"x" * 500)
            ok, errors = nz.validate_pbf_sizes(config, tmp)
            self.assertFalse(ok)
            self.assertEqual(len(errors), 2)
            self.assertIn("文件不存在", errors[0])
            self.assertIn("至少还差 400 bytes", errors[1])

    def test_accepts_complete_new_zealand_pbf(self):
        with tempfile.TemporaryDirectory() as tmp:
            expected = nz.CONFIG[0]["expected"]
            Path(tmp, nz.CONFIG[0]["pbf"]).write_bytes(b"x" * expected)
            self.assertEqual(nz.validate_pbf_sizes(pbf_dir=tmp), (True, []))


class CityConfiguration(unittest.TestCase):
    def test_city_fields_and_ids(self):
        nz.validate_config()
        self.assertEqual({city["id"] for city in nz.CONFIG}, {"auckland", "hamilton"})
        self.assertEqual({city["city_cn"] for city in nz.CONFIG}, {"奥克兰", "汉密尔顿"})
        self.assertTrue(all(city["country"] == "New Zealand" for city in nz.CONFIG))
        self.assertTrue(all(city["contour"] == "flat" for city in nz.CONFIG))

    def test_invalid_config_fails(self):
        with self.assertRaisesRegex(ValueError, "重复"):
            nz.validate_config([dict(nz.CONFIG[0]), dict(nz.CONFIG[0])])


class DemTiles(unittest.TestCase):
    def test_southern_hemisphere_tiles_use_southward_floor(self):
        by_id = {city["id"]: city for city in nz.CONFIG}
        self.assertEqual(nz.tile_names(nz.bbox(by_id["auckland"])), ["S37_00_E174_00"])
        self.assertEqual(nz.tile_names(nz.bbox(by_id["hamilton"])), ["S38_00_E175_00"])


class TodoUpdate(unittest.TestCase):
    def test_updates_counts_removes_cities_and_is_idempotent(self):
        original = (HERE / "presets-todo.md").read_text()
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp, "todo.md")
            path.write_text(original)
            nz.update_todo(path)
            once = path.read_text()
            nz.update_todo(path)
            self.assertEqual(path.read_text(), once)
            self.assertIn("# 预设待办清单（2026-12-14 新西兰批次后）", once)
            self.assertIn("已生成 42 城。", once)
            self.assertIn("奥克兰与汉密尔顿", once)
            self.assertNotIn("| 奥克兰 ", once)
            self.assertNotIn("| 汉密尔顿 ", once)


class RegistrationIdempotency(unittest.TestCase):
    def test_detects_exact_registered_id(self):
        text = "id: 'auckland',\n"
        self.assertEqual(nz.registration_state(text, "auckland"), "already")
        self.assertEqual(nz.registration_state(text, "auckland-city"), "needs-registration")


if __name__ == "__main__":
    unittest.main()
