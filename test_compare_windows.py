import unittest
from datetime import date, timedelta
from unittest.mock import patch

from compare_windows import compare, league_drift, selection_study


class WindowComparisonTests(unittest.TestCase):
    def test_largest_disagreement_is_concentrated_and_can_miss_direction(self):
        study = {r["days"]: r for r in selection_study()}
        for days, picks, washington, misses, mae, stress in (
                (7, 24, 14, 6, 155.99, 188.68), (28, 6, 5, 0, 382.59, 387.28)):
            row = study[days]
            self.assertEqual((row["picks"], row["sameDirection"]), (picks, picks))
            self.assertEqual(row["allRows"], picks * 30)
            self.assertAlmostEqual(row["errorCorrelation"], {7: 0.99751816, 28: 0.99512114}[days], places=7)
            self.assertEqual(row["teams"]["WAS"], washington)
            self.assertEqual((row["signMisses"], row["flips"]), (misses, 0))
            self.assertAlmostEqual(row["pairedMae"], mae, places=2)
            self.assertAlmostEqual(row["stressedMae"], stress, places=2)

    def test_drift_uses_both_sides_and_only_earlier_games(self):
        start = date(2025, 1, 1)
        games = [
            dict(date=(start - timedelta(days=151)).isoformat(),
                 h=dict(stl=4, tov=11), a=dict(stl=6, tov=9)),
            dict(date="2024-12-31", h=dict(stl=6, tov=14), a=dict(stl=9, tov=10)),
            dict(date="2025-01-01", h=None, a=None),
            dict(date="2025-01-02", h=None, a=None),
        ]
        # The older game's -10 per team has half the weight of the newer game's zero.
        self.assertAlmostEqual(league_drift(games, start.isoformat()), -10 / 3)
        with self.assertRaisesRegex(ValueError, "No games"):
            league_drift(games, games[0]["date"])

    def test_incomplete_frozen_inputs_are_rejected(self):
        with patch("pathlib.Path.read_bytes", return_value=b""), self.assertRaisesRegex(
                ValueError, "windows.csv"):
            compare()
        with patch("gzip.decompress", return_value=b"[]"), self.assertRaisesRegex(
                ValueError, "basketball.json.gz"):
            compare()

    def test_frozen_scores_and_whole_block_omissions(self):
        reports = compare()
        self.assertEqual(len(reports), 16)
        test = {(r["days"], r["baseline"]): r for r in reports if r["split"] == "test"}
        for days, blocks, wins, drift, paired in [(7, 24, 22, 228.71, 186.64),
                                                   (28, 6, 6, 659.32, 488.32)]:
            row = test[days, "Drift"]
            self.assertEqual((row["blocks"], row["wins"]), (blocks, wins))
            self.assertAlmostEqual(row["rmse"], drift, places=2)
            self.assertAlmostEqual(row["pairedRmse"], paired, places=2)
        self.assertEqual(test[7, "Flat"]["wins"], 22)
        self.assertEqual(test[28, "Form"]["wins"], 3)
        self.assertAlmostEqual(test[28, "Form"]["minGain"], 44.70, places=2)
        self.assertAlmostEqual(test[28, "Form"]["maxGain"], 83.12, places=2)
        self.assertEqual(test[28, "Form"]["reversals"], [])
        self.assertEqual(test[28, "Adjusted"]["reversals"], ["2026-03-10"])
        self.assertAlmostEqual(test[28, "Adjusted"]["minGain"], -2.43, places=2)
        issue = test[28, "Adjusted"]["influence"]
        self.assertEqual(len(issue["dates"]),6)
        self.assertEqual(len(issue["teams"]),30)
        self.assertAlmostEqual(issue["medianMse"],2197.42,places=2)
        self.assertAlmostEqual(issue["dates"][-1]["gainWithout"],-2.43,places=2)
        self.assertAlmostEqual(sum(t["difference"] for t in issue["teams"])/30,
                               sum(r["difference"] for r in issue["dates"])/6)
        self.assertEqual(len(issue["resampled"]),2)
        self.assertEqual(issue["resampled"],sorted(issue["resampled"]))
