import unittest

from forecast_audit import run


class ForecastAuditTests(unittest.TestCase):
    def test_concentration_direction_and_missingness_on_pinned_rows(self):
        results = run()
        for days, size, toward, closer, clubs in [
            ("7", 368, 178, 174, ["MEM"]), ("28", 172, 104, 103, ["UTA", "DET", "OKC"])
        ]:
            r = results[days]
            self.assertEqual((r["rows"], r["teams"]), (size, 30))
            self.assertEqual(r["compared"]["EqualSplice"]["toward"], toward)
            self.assertEqual(r["compared"]["EqualSplice"]["closer"], closer)
            self.assertEqual(r["concentrated"], clubs)
            self.assertGreater(r["share"], 1)
            self.assertGreater(*r["rest_rmse"])
            self.assertLess(r["excluded_paired_rmse"], r["compared"]["Paired"]["rmse"])
        self.assertEqual(results["opponents"]["games"], 1230)
        self.assertEqual(results["future_opponents"], {"7": 8, "28": 18})
        self.assertEqual(results["after_quarterfinals"]["games"], 29)
        self.assertAlmostEqual(results["opponents"]["correlation"], -.978723, places=6)
