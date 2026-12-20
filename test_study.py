import unittest

from test_forecast import HOME, AWAY, game


class StudyTests(unittest.TestCase):
    def test_opening_day_starts_full_blocks_and_discards_partial_tail(self):
        from study import replay
        games = [dict(game("2023-12-31"), season=2023),
                 game("2024-10-20"), game("2024-10-26"), game("2024-10-27")]
        rows = replay(games, 2024, 7)
        self.assertEqual([(r["start"], r["team"], r["actual"]) for r in rows],
                         [("2024-10-20", "BOS", 144), ("2024-10-20", "DEN", -150)])

    def test_holdout_cannot_change_model_or_uncertainty(self):
        from study import evaluate, bounds
        validation = [dict(team="DEN", games=1, start="2024-10-20",
                           Flat=0, Form=22, Adjusted=5, Paired=11, actual=10)]
        test = [dict(validation[0], actual=0, start="2025-10-20")]
        report, quantiles = evaluate(validation, test)
        self.assertEqual(report["selected"], "Paired")
        self.assertEqual(bounds(22, 4, quantiles), (20, 20))
        self.assertEqual(bounds(0, 0, quantiles), (0, 0))
        self.assertEqual(report["coverage"], 0)

    def test_snapshot_labels_drivers_and_uses_only_completed_games(self):
        from study import profiles
        source = [game("2024-11-01"), game("2024-11-02", AWAY, HOME),
                  game("2024-11-03", None, None)]
        team = profiles(source, 2024)["BOS"]
        self.assertEqual(team["total"], -3)
        self.assertEqual(team["drivers"]["Result"], 0)
        self.assertEqual(team["path"][1]["move"], -75)
        self.assertEqual(len(team["path"]), 2)
