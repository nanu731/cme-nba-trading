import unittest
from datetime import date
from unittest.mock import patch

from test_forecast import HOME, AWAY


@patch("forward.today", return_value=date(2027, 1, 18))
class ForwardTests(unittest.TestCase):
    def setUp(self):
        from forward import read_freeze
        self.frozen = read_freeze()
        self.games = [dict(date=d, home=h, away=a, neutral=n, h=HOME, a=AWAY)
                      for d, h, a, n in self.frozen["schedule"]]

    def test_each_window_must_close_on_eastern_calendar(self, clock):
        from forward import check_closed, evaluate
        clock.return_value = date(2026, 12, 27)
        with self.assertRaisesRegex(ValueError, "Wait for"):
            evaluate(7, None)
        for days, last, first in [(7, "2026-12-27", "2026-12-28"),
                                  (28, "2027-01-17", "2027-01-18")]:
            with self.assertRaises(ValueError):
                check_closed(days, date.fromisoformat(last))
            check_closed(days, date.fromisoformat(first))

    def test_all_teams_and_only_window_contributions(self, clock):
        from forward import score
        import ingest
        for days, count in [(7, 53), (28, 211)]:
            report = score(self.frozen, self.games, days)
            self.assertEqual(set(report["teams"]), ingest.TEAMS)
            self.assertEqual(sum(r["games"] for r in report["teams"].values()), count * 2)
            # Each synthetic game contributes +72 and -75, excluding the gap.
            self.assertEqual(sum(r["actual"] for r in report["teams"].values()), -3 * count)
            self.assertAlmostEqual(report["bias"], sum(r["estimate"] - r["actual"]
                                   for r in report["teams"].values()) / 30)

    def test_changes_to_rest_days_or_venues_and_partial_boxes_stop_scoring(self, clock):
        from forward import score
        for changed in [self.games[1:], self.games + [self.games[0]],
                        [dict(g, neutral=not g["neutral"]) for g in self.games],
                        [dict(g, h=None) for g in self.games]]:
            with self.assertRaises(ValueError):
                score(self.frozen, changed, 7)

    def test_early_window_does_not_depend_on_later_games(self, clock):
        from forward import score
        week = [g for g in self.games if g["date"] < "2026-12-28"]
        self.assertEqual(score(self.frozen, week, 7), score(self.frozen, self.games, 7))
        with self.assertRaises(ValueError):
            score(self.frozen, week, 28)

    def test_edited_forecasts_are_rejected(self, clock):
        from forward import read_freeze
        with patch("pathlib.Path.read_bytes", return_value=b"{}"), self.assertRaisesRegex(
                ValueError, "differs"):
            read_freeze()
