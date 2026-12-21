import json
import unittest

from blend_study import ROOT, render
from optimized_study import SUMMARY, evaluate, fit, walk_forward


def window(a, b, c, actual, start="2026-11-08"):
    return dict(start=start, days="7", actual=actual, forecasts=dict(
        RotationSplice=a, DepthSplice=b, NoMovesSplice=c, EqualSplice=(a+b+c)/3))


class OptimizedStudyTests(unittest.TestCase):
    def test_interior_edges_and_vertices(self):
        # Feasible predictions form the triangle (10, 0), (0, 10), (0, 0).
        for target, expected in [((2, 3), (.2, .3, .5)), ((10, 4), (.8, .2, 0)),
                                 ((-1, 4), (0, .4, .6)), ((2, -1), (.2, 0, .8)),
                                 ((13, 1), (1, 0, 0)), ((0, 15), (0, 1, 0)),
                                 ((-5, -2), (0, 0, 1))]:
            rows = [window(10, 0, 0, target[0]), window(0, 10, 0, target[1])]
            self.assertEqual(fit(rows), dict(zip(("Rotation", "Depth", "NoMoves"), expected)))

    def test_degenerate_designs_are_deterministic(self):
        equal = fit([window(.01, .01, .01, 1)])
        self.assertEqual(equal, dict(Rotation=1/3, Depth=1/3, NoMoves=1/3))
        rows = [window(0, 4, 8, 1), window(0, 8, 16, 2)]
        self.assertEqual(fit(rows), dict(Rotation=.75, Depth=.25, NoMoves=0))
        self.assertEqual(fit(rows), fit(rows[::-1]))
        with self.assertRaises(ValueError):
            fit([])

    def test_only_completed_windows_enter_each_dates_fit(self):
        # Nov 8 matures on Nov 15. Mutating all later outcomes cannot affect these issues.
        for later in (-1000, 1000):
            sample = [window(0, 3, 9, 9 if start == "2026-11-08" else later, start)
                      for start in ("2026-11-15", "2026-11-14", "2026-11-08") for _ in range(2)]
            self.assertEqual(walk_forward(sample), 1)
            self.assertEqual([r["forecasts"]["WalkForward"] for r in sample], [9, 9, 4, 4, 4, 4])
        with self.assertRaises(ValueError):
            walk_forward([sample[0], dict(sample[1], days="28")])

    def test_fit_stays_out_of_replay_rankings_and_preserves_all_controls(self):
        result = evaluate()
        self.assertEqual(render(result), SUMMARY.read_text())
        prior = json.loads((ROOT / "web/matchup.json").read_text())
        for days, alias, trained, checks, same in [
                ("7", "RotationSplice", 151, 30, 28), ("28", "NoMovesSplice", 0, 9, 9)]:
            report = result[days]
            fitted = report["fit"]
            self.assertEqual(fitted["alias"], alias)
            self.assertEqual(fitted["weights"][alias.removesuffix("Splice")], 1)
            for key in ("rmse", "mae"):
                self.assertEqual(fitted[key], report["models"][alias][key])
            self.assertEqual(report["trainedGames"], trained)
            self.assertEqual(report["sensitivity"], dict(checks=checks, sameLeader=same))
            for label in ([None, "november", "december"] if days == "7" else [None]):
                sample = report[label] if label else report
                control = prior[days][label] if label else prior[days]
                for key in ("games", "eligible", "dates", "bestOverall"):
                    self.assertEqual(sample[key], control[key])
                self.assertEqual(sample["models"].keys(), control["models"].keys() | {"WalkForward"})
                for model, values in control["models"].items():
                    self.assertEqual(sample["models"][model], values)
        monthly = result["28"]["models"]
        self.assertEqual(monthly["WalkForward"], monthly["EqualSplice"])
        self.assertNotIn("december", result["28"])
        weekly = result["7"]
        self.assertAlmostEqual(weekly["models"]["WalkForward"]["rmse"], 194.77283156)
        locked = weekly["december"]["locked"]
        self.assertAlmostEqual(locked["weights"]["Rotation"], .5222219824)
        self.assertEqual(locked["weights"]["Depth"], 0)
        self.assertAlmostEqual(locked["rmse"], 171.82675057)
        self.assertAlmostEqual(locked["mae"], 138.04297420)
