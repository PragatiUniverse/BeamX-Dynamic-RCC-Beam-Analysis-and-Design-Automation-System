import unittest
from beamx.beam_calculator import calculate_beam_design
from beamx.load_analysis import compute_effective_geometry, compute_load_summary, compute_sfd_bmd


class TestContinuousBeam(unittest.TestCase):
    def test_two_span_symmetric_udl_exact_theory(self):
        data = {
            "clearSpanM": 5.0,
            "supportWidthLeftMm": 300,
            "supportWidthRightMm": 300,
            "intermediateSupportWidthMm": 300,
            "clearCoverMm": 25,
            "aggregateSizeMm": 20,
            "supportCondition": "continuous",
            "leftEndFixed": False,
            "rightEndFixed": False,
            "momentRedistributionPercent": 0,
            "continuousSpans": [
                {"id": "1", "clearSpanM": 5.0, "liveLoadKnM": 10.0, "additionalDeadLoadKnM": 8.0},
                {"id": "2", "clearSpanM": 5.0, "liveLoadKnM": 10.0, "additionalDeadLoadKnM": 8.0},
            ],
            "pointLoads": [],
        }
        geom = compute_effective_geometry(data, 250, 450)
        loads = compute_load_summary(data, geom)
        res = compute_sfd_bmd("continuous", geom, loads, data)

        l_span = geom["spans"][0]["effectiveSpanM"]
        w_u = geom["spans"][0]["factoredUdlKnM"]
        sup = res["reactions"]["supportReactionsList"]

        self.assertEqual(len(sup), 3)
        # Exact analytical values for 2 equal spans under uniform load:
        # M_B = -w*L^2/8, R_A = R_C = 0.375*w*L, R_B = 1.25*w*L
        self.assertAlmostEqual(sup[1]["elasticMomentFactoredKnm"], -(w_u * l_span * l_span) / 8.0, places=1)
        self.assertAlmostEqual(sup[0]["factoredKn"], 0.375 * w_u * l_span, places=1)
        self.assertAlmostEqual(sup[1]["factoredKn"], 1.25 * w_u * l_span, places=1)
        self.assertAlmostEqual(sup[2]["factoredKn"], 0.375 * w_u * l_span, places=1)

    def test_three_span_unequal_with_moment_redistribution_equilibrium(self):
        base_data = {
            "clearSpanM": 5.0,
            "supportWidthLeftMm": 300,
            "supportWidthRightMm": 300,
            "intermediateSupportWidthMm": 300,
            "clearCoverMm": 25,
            "aggregateSizeMm": 20,
            "supportCondition": "continuous",
            "leftEndFixed": False,
            "rightEndFixed": False,
            "momentRedistributionPercent": 0,
            "continuousSpans": [
                {"id": "1", "clearSpanM": 4.5, "liveLoadKnM": 10.0, "additionalDeadLoadKnM": 8.0},
                {"id": "2", "clearSpanM": 6.5, "liveLoadKnM": 15.0, "additionalDeadLoadKnM": 12.0},
                {"id": "3", "clearSpanM": 5.0, "liveLoadKnM": 10.0, "additionalDeadLoadKnM": 8.0},
            ],
            "pointLoads": [{"id": "p1", "magnitudeKn": 30.0, "positionM": 8.0, "loadType": "live"}],
        }
        red_data = {**base_data, "momentRedistributionPercent": 20}

        geom = compute_effective_geometry(base_data, 300, 550)
        loads = compute_load_summary(base_data, geom)
        res_el = compute_sfd_bmd("continuous", geom, loads, base_data)
        res_red = compute_sfd_bmd("continuous", geom, loads, red_data)

        # Global vertical equilibrium must hold identically after redistribution
        sum_r_red = sum(s["factoredKn"] for s in res_red["reactions"]["supportReactionsList"])
        self.assertAlmostEqual(sum_r_red, loads["totalFactoredLoadKn"], delta=0.1)

        # Interior support hogging moments reduced by exactly 20%
        sup_b_el = res_el["reactions"]["supportReactionsList"][1]["elasticMomentFactoredKnm"]
        sup_b_red = res_red["reactions"]["supportReactionsList"][1]["redistributedMomentFactoredKnm"]
        self.assertAlmostEqual(sup_b_red, sup_b_el * 0.80, places=1)

        # Midspan sagging moment must increase when interior hogging moments are reduced
        self.assertGreater(res_red["maxPositiveMomentKnm"], res_el["maxPositiveMomentKnm"])

    def test_redistribution_limit_validation_and_ductility(self):
        bad = {
            "clearSpanM": 5.0,
            "supportWidthLeftMm": 300,
            "supportWidthRightMm": 300,
            "intermediateSupportWidthMm": 300,
            "clearCoverMm": 25,
            "aggregateSizeMm": 20,
            "supportCondition": "continuous",
            "momentRedistributionPercent": 35,
            "continuousSpans": [
                {"id": "1", "clearSpanM": 5.0, "liveLoadKnM": 10.0, "additionalDeadLoadKnM": 8.0},
                {"id": "2", "clearSpanM": 5.0, "liveLoadKnM": 10.0, "additionalDeadLoadKnM": 8.0},
            ],
            "concreteGrade": "M25",
            "steelGrade": "Fe500",
            "sizingMode": "auto",
            "pointLoads": [],
        }
        out_bad = calculate_beam_design(bad)
        self.assertEqual(out_bad["status"], "NOT VERIFIED")

        # Valid 3-span auto-sized design must converge to SAFE
        good = {**bad, "momentRedistributionPercent": 15}
        out_good = calculate_beam_design(good)
        self.assertEqual(out_good["status"], "SAFE")
        self.assertTrue(out_good["redistributionDuctilityOk"])


if __name__ == "__main__":
    unittest.main()
