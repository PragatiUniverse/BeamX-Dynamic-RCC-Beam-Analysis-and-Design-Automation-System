import unittest
from beamx.load_analysis import compute_effective_geometry, compute_load_summary


class TestLoads(unittest.TestCase):
    def test_self_weight_and_factored_udl(self):
        data = {
            "clearSpanM": 6.0,
            "supportWidthLeftMm": 300,
            "supportWidthRightMm": 300,
            "clearCoverMm": 25,
            "aggregateSizeMm": 20,
            "supportCondition": "simply_supported",
            "liveLoadKnM": 12.0,
            "additionalDeadLoadKnM": 10.0,
            "pointLoads": [],
        }
        geom = compute_effective_geometry(data, 250, 500)
        loads = compute_load_summary(data, geom)
        # Self-weight = 25 * 0.25 * 0.5 = 3.125 kN/m
        self.assertAlmostEqual(loads["selfWeightKnM"], 3.125, places=3)
        # Service UDL = 3.125 + 10 + 12 = 25.125 kN/m
        self.assertAlmostEqual(loads["totalServiceUdlKnM"], 25.125, places=3)
        # Factored UDL = 1.5 * 25.125 = 37.6875 kN/m
        self.assertAlmostEqual(loads["factoredUdlKnM"], 37.6875, places=4)


if __name__ == "__main__":
    unittest.main()
