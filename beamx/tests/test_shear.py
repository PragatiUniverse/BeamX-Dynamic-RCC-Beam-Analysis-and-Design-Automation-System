import unittest
from beamx.beam_calculator import calculate_beam_design


class TestShear(unittest.TestCase):
    def test_shear_design_and_stirrup_spacing(self):
        data = {
            "clearSpanM": 6.0,
            "supportWidthLeftMm": 300,
            "supportWidthRightMm": 300,
            "sizingMode": "manual",
            "beamWidthMm": 250,
            "overallDepthMm": 500,
            "clearCoverMm": 25,
            "aggregateSizeMm": 20,
            "supportCondition": "simply_supported",
            "liveLoadKnM": 12.0,
            "additionalDeadLoadKnM": 10.0,
            "pointLoads": [],
            "concreteGrade": "M25",
            "steelGrade": "Fe500",
            "reinforcementPreference": "auto",
            "stirrupDiaPreference": "auto",
        }
        out = calculate_beam_design(data)
        shear = out["shear"]
        self.assertLessEqual(shear["nominalShearStressMpa"], shear["tauCMaxMpa"])
        self.assertGreaterEqual(shear["providedSpacingMm"], 75)
        self.assertLessEqual(shear["providedSpacingMm"], shear["codeMaxSpacingMm"])
        self.assertEqual(shear["shearStatus"], "SAFE")


if __name__ == "__main__":
    unittest.main()
