import unittest
from beamx.load_analysis import compute_effective_geometry, compute_load_summary, compute_sfd_bmd


class TestSfdBmd(unittest.TestCase):
    def test_simply_supported_udl_moment_and_shear(self):
        data = {
            "clearSpanM": 5.0,
            "supportWidthLeftMm": 250,
            "supportWidthRightMm": 250,
            "clearCoverMm": 25,
            "aggregateSizeMm": 20,
            "supportCondition": "simply_supported",
            "liveLoadKnM": 10.0,
            "additionalDeadLoadKnM": 5.0,
            "pointLoads": [],
        }
        geom = compute_effective_geometry(data, 250, 450)
        loads = compute_load_summary(data, geom)
        res = compute_sfd_bmd("simply_supported", geom, loads)
        w_u = loads["factoredUdlKnM"]
        l_eff = geom["effectiveSpanM"]
        expected_v = w_u * l_eff / 2.0
        expected_m = w_u * (l_eff**2) / 8.0
        self.assertAlmostEqual(res["maxPositiveShearKn"], expected_v, places=1)
        self.assertAlmostEqual(res["maxPositiveMomentKnm"], expected_m, places=1)

    def test_cantilever_tip_load(self):
        data = {
            "clearSpanM": 3.0,
            "supportWidthLeftMm": 300,
            "supportWidthRightMm": 300,
            "clearCoverMm": 25,
            "aggregateSizeMm": 20,
            "supportCondition": "cantilever",
            "liveLoadKnM": 0.0,
            "additionalDeadLoadKnM": 0.0,
            "pointLoads": [{"id": "1", "magnitudeKn": 20.0, "positionM": 3.0, "loadType": "live"}],
        }
        geom = compute_effective_geometry(data, 250, 450)
        loads = compute_load_summary(data, geom)
        res = compute_sfd_bmd("cantilever", geom, loads)
        l_eff = geom["effectiveSpanM"]
        w_u = loads["factoredUdlKnM"]
        expected_hogging = -(w_u * l_eff * l_eff / 2.0 + 30.0 * 3.0)
        self.assertAlmostEqual(res["maxNegativeMomentKnm"], expected_hogging, places=0)


if __name__ == "__main__":
    unittest.main()
