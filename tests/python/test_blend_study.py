import json
import unittest

from blend_study import INPUTS, ROOT, SUMMARY, archive, combine, evaluate, matched, opening_games, render


class BlendStudyTests(unittest.TestCase):
    def test_first_game_replaced_once_and_half_uses_whole_horizon(self):
        row = dict(Market=20, Paired=16, NoMoves=30, Depth=-10, Rotation=-24)
        today = dict(PairedToday=-3, NoMovesToday=7, DepthToday=-4, RotationToday=-1)
        # The Market opening game contributes +1. Keep the player forecast for later games.
        self.assertEqual(combine(row, today), dict(
            NoMovesHalf=25, DepthHalf=5, RotationHalf=-2,
            NoMovesSplice=24, DepthSplice=-5, RotationSplice=-22))

    def test_game_horizon_and_team_must_match_once(self):
        source = archive()
        rows = INPUTS.read_text().splitlines()
        for changed in [rows[:-1], rows + [rows[1]], [rows[0], "0" + rows[1], *rows[2:]],
                        [rows[0], rows[1].rsplit(",", 1)[0] + ",nan", *rows[2:]]]:
            with self.assertRaises(ValueError):
                matched(source, changed)

    def test_private_refit_requires_same_opponent_horizon_and_forecasts(self):
        source = archive()[:1]
        row = source[0]
        control = dict(row, days=int(row["days"]), actual=int(row["actual"]), games=int(row["games"]),
                       today=1, RotationToday=2, NoMovesToday=3, DepthToday=4)
        for name in ("Rotation", "NoMoves", "Depth", "Paired"):
            control[name] = float(row[name])
        self.assertTrue(opening_games(source, [control]).endswith(b"4.00000000,1.00000000\n"))
        for bad in (dict(control, opp=row["team"]), dict(control, Rotation=0), dict(control, days=28)):
            with self.assertRaisesRegex(ValueError, "changed the frozen control"):
                opening_games(source, [bad])

    def test_november_selection_excludes_windows_running_into_december(self):
        weekly = evaluate()["7"]
        early, late = weekly["november"], weekly["december"]
        self.assertEqual((early["games"], early["eligible"], early["dates"]), (98, 122, 15))
        self.assertEqual(early["bestCombo"], "RotationSplice")
        self.assertEqual(late["bestCombo"], "NoMovesSplice")
        self.assertAlmostEqual(late["models"][early["bestCombo"]]["rmse"], 172.5325, places=4)

    def test_offline_replay_matches_prior_metrics_and_coverage(self):
        result = evaluate()
        self.assertEqual(render(result), SUMMARY.read_text())
        previous = json.loads((ROOT / "web/market.json").read_text())
        for sample, control in [(result[d], previous[d]) for d in ("7", "28")] + [
                (result["7"]["december"], previous["7"]["december"])]:
            for key in ("games", "eligible", "dates"):
                self.assertEqual(sample[key], control[key])
            self.assertEqual(len(sample["models"]), 28)
            for name, stats in control["models"].items():
                for key, value in stats.items():
                    self.assertAlmostEqual(sample["models"][name][key], value)
        for sample in result.values():
            self.assertEqual(sum(sample["leaveOneOut"].values()), sample["dates"])
        self.assertNotIn("december", result["28"])
        self.assertEqual(sum(result["7"]["leaveWeekOut"].values()), 30)
        self.assertEqual(result["7"]["leaveWeekOut"]["RotationSplice"], 28)
        self.assertEqual(result["7"]["leaveWeekOut"]["NoMovesSplice"], 2)
        self.assertEqual(result["28"]["leaveWeekOut"]["NoMovesSplice"], 9)
