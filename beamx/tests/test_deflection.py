import unittest
from beamx.beam_calculator import calculate_beam_design


class TestDeflection(unittest.TestCase):
    def test_auto_sizing_satisfies_annex_c_deflection(self):
        data = {
            "clearSpanM": 6.0,
            "supportWidthLeftMm": 300,
            "supportWidthRightMm": 300,
            "sizingMode": "auto",
            "clearCoverMm": 25,
            "aggregateSizeMm": 20,
            "supportCondition": "simply_supported",
            "liveLoadKnM": 12.0,
            "additionalDeadLoadKnM": 10.0,
            "pointLoads": [{"id": "1", "magnitudeKn": 25.0, "positionM": 3.0, "loadType": "live"}],
            "concreteGrade": "M25",
            "steelGrade": "Fe500",
            "reinforcementPreference": "auto",
            "stirrupDiaPreference": "auto",
        }
        out = calculate_beam_design(data)
        self.assertEqual(out["status"], "SAFE")
        self.assertLessEqual(
            out["deflection"]["totalLongTermDeflectionMm"],
            out["deflection"]["permissibleTotalMm"],
        )
        self.assertGreater(out["deflection"]["creepDeflectionMm"], 0.0)


if __name__ == "__main__":
    unittest.main()
