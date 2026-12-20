import json
import unittest

import numpy as np

from compare_windows import _frozen_inputs, league_drift
from forecast import MODELS
from rotation_score import _gains, _horizon, _select, score


class RotationScoreTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # Synthetic challenger predictions on the real frozen universe.
        games, groups = _frozen_inputs()
        cls.rows = []
        for (split, days, start), block in groups.items():
            drift = league_drift(games, start)
            for r in block:
                cls.rows.append(dict(
                    split=split, days=days, start=start, team=r["team"], games=int(r["games"]),
                    actual=int(r["actual"]), Drift=drift * int(r["games"]),
                    **{m: float(r[m]) for m in MODELS}, Rotation=float(r["Paired"]),
                    NoReports=float(r["Adjusted"]), NoMatchup=0., out=2 if r["team"] == "ATL" else 0))

    def test_frozen_controls_and_downgrade_counts(self):
        report = score(reversed(self.rows))
        json.dumps(report, allow_nan=False)
        for days, n, blocks, paired in (("7", 720, 24, 186.64), ("28", 180, 6, 488.32)):
            s = report[days]
            self.assertEqual((s["n"], s["activeN"], s["validationN"]), (n, n, n))
            self.assertEqual((s["blocks"], s["outN"], s["outAppearances"]), (blocks, blocks, 2 * blocks))
            self.assertAlmostEqual(s["models"]["Paired"]["rmse"], paired, places=2)
            self.assertEqual(s["models"]["Rotation"], s["models"]["Paired"])
            self.assertEqual(s["gains"]["Rotation"]["Paired"]["ci95"], [0, 0])
            self.assertEqual(s["disagreementRms"]["Paired"], 0)
            self.assertAlmostEqual(s["errorCorrelation"]["Paired"], 1)
            self.assertAlmostEqual(s["forecastCorrelation"]["Paired"], 1)

    def test_reject_changed_or_incomplete_inputs(self):
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            score(self.rows[:-1] + [self.rows[0]])
        with self.assertRaisesRegex(ValueError, "Missing"):
            score(self.rows[30:])
        with self.assertRaisesRegex(ValueError, "Unexpected"):
            score(self.rows + [dict(self.rows[0], split="future")])
        for k in ("actual", "games", *MODELS, "Drift"):
            with self.subTest(field=k), self.assertRaisesRegex(ValueError, "mismatch"):
                score([dict(self.rows[0], **{k: self.rows[0][k] + 1})] + self.rows[1:])
        for invalid in (dict(out=-1), dict(Rotation=float("nan")), dict(NoMatchup=None)):
            with self.assertRaises(ValueError):
                score([dict(self.rows[0], **invalid)] + self.rows[1:])

    def test_test_labels_cannot_change_either_choice(self):
        validation = [dict(self.rows[i], actual=0, Paired=p, Adjusted=a, Rotation=r)
                      for i, (p, a, r) in enumerate([(1, -1, 0), (1, 1, -1)])]
        test = [dict(row, start=str(i), out=0) for i, row in enumerate(validation)]
        a, b = [_horizon(validation, [dict(r, actual=r[m]) for r in test])
                for m in ("Paired", "Rotation")]
        self.assertNotEqual(a["models"]["Rotation"]["rmse"], b["models"]["Rotation"]["rmse"])
        self.assertEqual(a["weights"], b["weights"])
        self.assertEqual(a["weights"]["Team"], dict(Paired=.5, Adjusted=.5))
        self.assertEqual(a["weights"]["Selected"], dict(Paired=.25, Adjusted=.25, Rotation=.5))
        self.assertIsNone(a["models"]["Rotation"]["outRmse"])

    def test_ties_prefer_fewer_models_then_paired_then_adjusted(self):
        for errors, winner in [((1, -1, 0), "Rotation"), ((1, 1, 1), "Paired"), ((2, 1, 1), "Adjusted")]:
            val = dict(zip(("Paired", "Adjusted", "Rotation"), np.array(errors)))
            self.assertEqual(_select(val, tuple(val))[winner], 1)

    def test_gains_keep_models_and_teams_on_matching_dates(self):
        draws = np.array([[0, 0], [0, 1], [1, 0], [1, 1]])
        g = _gains(np.array([1, 9]), np.array([4, 1]), ["a", "b"], draws)
        gain = np.sqrt(5) - np.sqrt(2.5)
        self.assertAlmostEqual(g["gain"], gain)
        self.assertEqual(g["byStart"], {"a": -1, "b": 2})
        self.assertEqual((g["wins"], g["minGain"], g["maxGain"]), (1, -1, 2))
        np.testing.assert_allclose(g["ci95"], [-1 + .075 * (gain + 1), 2 - .075 * (2 - gain)])
