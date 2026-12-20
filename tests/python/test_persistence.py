import json
import unittest

from depth_study import SUMMARY
from persistence import availability, evaluate, forecasts, qualifies
from rotation_study import archived


class PersistenceTests(unittest.TestCase):
    def test_only_previous_same_team_gap_matters(self):
        # No outcomes required. Both directions count and a tie breaks the run.
        rows = [dict(start=i, team=t, Rotation=v, Paired=0, Half=v / 2)
                for i, values in enumerate([(8, -6), (4, -8), (-6, 2), (0, 4), (-2, 8)])
                for t, v in zip(("ATL", "BOS"), values)]
        expected = {"ATL": [4, 4, -3, 0, -1], "BOS": [-3, -8, 1, 4, 8]}

        def predictions(team, sample):
            return [r["Persistence"] for r in forecasts(sample) if r["team"] == team]

        for team, values in expected.items():
            self.assertEqual(predictions(team, rows[::-1]), values)
            self.assertEqual(predictions(team, rows[:6]), values[:3])
            self.assertEqual(predictions(team, rows[2:4]), [values[1] / 2])

    def test_no_change_preserves_both_paths_and_requires_identical_controls(self):
        replay = [dict(row, Silent=row["Rotation"]) for row in archived()]
        for splits in availability(replay).values():
            for sample in splits.values():
                for model in ("Rotation", "Persistence"):
                    self.assertEqual(sample["changed"][model], 0)
                    self.assertEqual(sample["models"][model], sample["models"][model + "Silent"])
        with self.assertRaisesRegex(ValueError, "Incomplete"):
            availability(replay[:-1])
        replay[0]["actual"] += 1
        with self.assertRaisesRegex(ValueError, "control"):
            availability(replay)

    def test_frozen_comparisons_and_calendar(self):
        report = evaluate()
        json.dumps(report, allow_nan=False)
        self.assertFalse(report["qualifies"])
        archived = json.loads(SUMMARY.read_text())
        for days, starts, continued, rmse, indiana, higher in [
                ("7", 24, 518, 181.1142, 5, 4), ("28", 6, 108, 464.3320, 2, 3)]:
            test = report[days]["test"]
            self.assertEqual((test["n"], test["games"]), (30 * starts, 1177))
            self.assertEqual(test["continued"]["n"], continued)
            self.assertAlmostEqual(test["models"]["Persistence"]["rmse"], rmse, places=4)
            for name, stats in archived[days]["models"].items():
                for key in ("rmse", "mae", "bias"):
                    self.assertAlmostEqual(test["models"][name][key], stats[key])
            largest = test["largest"]
            self.assertEqual((largest["n"], largest["teams"]["IND"]), (starts, indiana))
            self.assertEqual((largest["higher"]["n"], largest["lower"]["n"]), (higher, starts - higher))
            for split in ("validation", "test"):
                season = report[days][split]
                self.assertEqual(len(season["omitTeam"]), 30)
                self.assertEqual(len(season["periods"]), 6)
                self.assertEqual(season["omitPeriod"].keys(), season["periods"].keys())
                self.assertEqual(season["periods"].keys(), report["7"][split]["periods"].keys())
                opening = season["opening"]
                self.assertEqual(opening["n"], 30)
                self.assertEqual(opening["models"]["Half"], opening["models"]["Persistence"])
                self.assertEqual(season["changed"]["n"] + 30, season["other"]["n"])
                self.assertEqual(season["continued"]["models"]["Rotation"],
                                 season["continued"]["models"]["Persistence"])
                self.assertEqual(season["other"]["models"]["Half"], season["other"]["models"]["Persistence"])

    def test_both_parents_and_horizons_must_pass_before_rounding(self):
        def season(split):
            better = dict(Paired=100, Rotation=100, Persistence=99 if split == "test" else 99.9)
            return dict(models={name: dict(rmse=v) for name, v in better.items()},
                        omitTeam={"ATL": better.copy()}, omitPeriod={"2025-10-21": better.copy()})

        report = {d: {s: season(s) for s in ("validation", "test")} for d in ("7", "28")}
        self.assertTrue(qualifies(report))
        for horizon in report.values():
            for ref in ("Paired", "Rotation"):
                for split, threshold in (("test", 99.99999), ("validation", 99.9)):
                    sample = horizon[split]
                    sample["models"][ref]["rmse"] = threshold
                    self.assertFalse(qualifies(report))
                    sample["models"][ref]["rmse"] = 100
                    for key in ("omitTeam", "omitPeriod"):
                        omit = next(iter(sample[key].values()))
                        omit[ref] = omit["Persistence"]
                        self.assertFalse(qualifies(report))
                        omit[ref] = 100
                    self.assertTrue(qualifies(report))
