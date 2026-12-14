"""迈阿密可可海滩预设管线纯逻辑测试。"""
import importlib.util
from pathlib import Path
import tempfile
import unittest
HERE = Path(__file__).resolve().parent
SPEC = importlib.util.spec_from_file_location("build_miami_cocoa_cities", HERE / "build-miami-cocoa-cities.py")
mod = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(mod)
class PbfPreflight(unittest.TestCase):
    def test_partial_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            config=[dict(mod.CONFIG[0], pbf="partial.pbf", expected=1000)]
            Path(tmp,"partial.pbf").write_bytes(b"x"*500)
            ok,errors=mod.validate_pbf_sizes(config,tmp)
            self.assertFalse(ok); self.assertIn("比预期少 500 bytes",errors[0])
class Config(unittest.TestCase):
    def test_fields(self):
        mod.validate_config()
        self.assertEqual({c["id"] for c in mod.CONFIG},{"miami","cocoa-beach"})
        self.assertEqual([(c["lat"],c["lng"]) for c in mod.CONFIG],[(25.7617,-80.1918),(28.3200,-80.6076)])
        self.assertEqual([c["contour"] for c in mod.CONFIG],["coastal","coastal"])
    def test_invalid(self):
        with self.assertRaisesRegex(ValueError,"重复"):
            mod.validate_config([dict(mod.CONFIG[0]),dict(mod.CONFIG[0])])
        with self.assertRaisesRegex(ValueError,"预期两个"):
            mod.validate_config(mod.CONFIG[:1])
class Tiles(unittest.TestCase):
    def test_tiles(self):
        by={c["id"]:c for c in mod.CONFIG}
        self.assertEqual(mod.tile_names(mod.bbox(by["miami"])),["N25_00_W081_00"])
        self.assertEqual(mod.tile_names(mod.bbox(by["cocoa-beach"])),["N28_00_W081_00"])
class Registration(unittest.TestCase):
    def test_exact(self):
        self.assertEqual(mod.registration_state("id: 'miami',\n","miami"),"already")
        self.assertEqual(mod.registration_state("id: 'miami',\n","mia"),"needs-registration")
if __name__=="__main__":
    unittest.main()
