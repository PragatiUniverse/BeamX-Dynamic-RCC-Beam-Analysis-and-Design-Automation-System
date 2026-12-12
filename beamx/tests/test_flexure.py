import unittest
from beamx.flexural_design import design_flexural_zone
from beamx.load_analysis import compute_effective_geometry


class TestFlexure(unittest.TestCase):
    def test_is456_singly_reinforced_beam(self):
        # Standard textbook check: b=230, D=450, c=25, stirrup=8, bar=16 => d = 409 mm
        # M20, Fe415 => xu,max/d = 0.48 => Mu,lim = 0.138 * 20 * 230 * 409^2 / 1e6 = 106.2 kNm
        data = {
            "clearSpanM": 5.0,
            "supportWidthLeftMm": 230,
            "supportWidthRightMm": 230,
            "clearCoverMm": 25,
            "aggregateSizeMm": 20,
            "supportCondition": "simply_supported",
            "steelGrade": "Fe415",
            "reinforcementPreference": "auto",
        }
        geom = compute_effective_geometry(data, 230, 450)
        res = design_flexural_zone("Positive (Sagging)", 80.0, geom, 20.0, 415.0, 0.48, "Fe415", data, 8.0)
        self.assertFalse(res["requiresCompressionSteel"])
        self.assertEqual(res["sectionClassification"], "Under-Reinforced")
        self.assertGreaterEqual(res["momentCapacityKnm"], 80.0)
        self.assertTrue(res["flexureOk"])


if __name__ == "__main__":
    unittest.main()
