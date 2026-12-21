import unittest

from forecast_audit import calendar_starts, coverage, run
from optimized_study import evaluate


class ForecastAuditTests(unittest.TestCase):
    def test_calendar_never_slides_to_a_later_match(self):
        self.assertEqual(calendar_starts("7"), [
            "2026-11-08", "2026-11-15", "2026-11-22", "2026-11-29",
            "2026-12-06", "2026-12-13"])
        self.assertEqual(calendar_starts("28"), ["2026-11-08"])
        missing = [dict(start="2026-11-15", team=t, opp=o, game_id="g",
                        Market="", Paired="4", actual="1") for t, o in [("A", "B"), ("B", "A")]]
        result = coverage(missing, [], calendar_starts("7"))
        self.assertEqual((result["starts"], result["eligible"], result["missing"]), (6, 1, 1))
        self.assertEqual(result["byStart"]["2026-11-08"], dict(eligible=0, games=0))
        self.assertEqual(result["byStart"]["2026-11-15"], dict(eligible=1, games=0))
        self.assertIsNone(result["matched"])
        for values in result["fallback"].values():
            self.assertEqual(values, dict(rmse=3, mae=3, p95=3, worst=3))
        with self.assertRaises(ValueError):
            coverage(missing[:1], [], calendar_starts("7"))
        with self.assertRaises(ValueError):
            coverage([dict(r, Market="0") for r in missing], [], calendar_starts("7"))

    def test_fixed_rules_are_scored_on_matched_and_all_scheduled_openers(self):
        for days, report in evaluate().items():
            audit = report["audit"]
            weekly = days == "7"
            self.assertEqual(audit["frozen"], "RotationSplice" if weekly else "NoMovesSplice")
            full = audit["all"]
            self.assertEqual((full["starts"], full["games"], full["eligible"]),
                             (36, 184, 230) if weekly else (15, 86, 109))
            self.assertEqual(full["missing"], full["eligible"] - full["games"])
            self.assertEqual(set(full["matched"]), {"RotationSplice", "DepthSplice",
                                                      "NoMovesSplice", "EqualSplice", "Paired"})
            for model, scores in full["matched"].items():
                self.assertEqual(scores["rmse"], report["models"][model]["rmse"])
                self.assertEqual(scores["mae"], report["models"][model]["mae"])
                missing_rmse = audit["risk"]["excluded_paired_rmse"]
                expected = (scores["rmse"]**2 * full["games"] + missing_rmse**2 * full["missing"])
                self.assertAlmostEqual(full["fallback"][model]["rmse"]**2, expected/full["eligible"])
            fixed = audit["calendar"]
            self.assertEqual((fixed["games"], fixed["eligible"]), (39, 46) if weekly else (7, 7))
            for label, expected in [("postCalibration", (52, 66)), ("postCup", (29, 40)),
                                    ("postCupCalendar", (10, 13))]:
                subset = audit[label]
                self.assertEqual((subset["games"], subset["eligible"]), expected if weekly else (0, 0))
                if not weekly:
                    self.assertIsNone(subset["matched"])
                    self.assertIsNone(subset["fallback"])
            for key, count, wins in [("leaveTeamOut", 30, 29 if weekly else 30),
                                     ("leaveWeekOut", 30 if weekly else 9, 26 if weekly else 9)]:
                checks = audit[key]
                self.assertEqual(checks["checks"], count)
                self.assertEqual(sum(checks["leaders"].values()), count)
                self.assertEqual(checks["beatEqual"], wins)
                self.assertEqual(checks["beatPaired"], count)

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
