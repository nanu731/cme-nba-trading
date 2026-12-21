import unittest

from schedule_audit import audit, outcomes
from test_forecast import game


class ScheduleAuditTests(unittest.TestCase):
    def test_neutral_venue_breaks_host_chain_and_next_trip_is_unknown(self):
        games = [game(f"2024-10-0{i}") for i in range(1, 6)]
        games[2]["neutral"] = True
        games[-1].update(home="DEN", away="BOS")
        scores = outcomes(reversed(games), 2024)
        self.assertEqual([scores[g["date"], "BOS"][1] for g in games],
                         ["unknown", "same host", "unknown", "unknown", "changed host"])
        with self.assertRaisesRegex(ValueError, "Ambiguous"):
            outcomes(games + games, 2024)

    def test_calibration_excludes_overlapping_outcomes(self):
        prior = dict(start="2024-10-01", games=1, actual=5, Paired=5)
        row = dict(start="2024-10-08", team="BOS", games=1, actual=3, Paired=5,
                   Adjusted=1, fixtures=[dict(date="2024-10-08", opp="DEN",
                                              venue=1, rest=-1, Paired=5)])
        scores = {("2024-10-08", "BOS"): (3, "unknown", None, "BOS")}
        result = audit([prior], [row], scores, 7)
        self.assertEqual(result["teams"]["BOS"]["coverage"], 0)
        self.assertEqual(result["context"]["less rest"]["bias"], 2)
        self.assertEqual(result["halfAdjusted"], 0)
        with self.assertRaisesRegex(ValueError, "Calibration"):
            audit([prior], [row], scores, 28)

    def test_player_combinations_on_matched_archive(self):
        from pathlib import Path
        from schedule_audit import player_check

        data = Path(__file__).resolve().parents[2] / "data"
        for days, count, average, reduced in ((7, 720, 180.98, 181.11), (28, 180, 469.96, 470.16)):
            result = player_check(data, days)
            self.assertEqual(result["n"], count)
            self.assertAlmostEqual(result["rmse"]["average"], average, places=2)
            self.assertAlmostEqual(result["rmse"]["halfHealth"], reduced, places=2)

    def test_shared_airport_and_phoenix_dst(self):
        from schedule_audit import AIRPORTS, route
        from ingest import TEAMS

        self.assertEqual(set(AIRPORTS), set(TEAMS))
        self.assertEqual(route("LAL", "LAC", "2026-01-10"), (0, 0))
        km, winter = route("PHX", "LAL", "2026-01-10")
        self.assertTrue(570 < km < 620)
        self.assertEqual(winter, -1)
        self.assertEqual(route("PHX", "LAL", "2026-03-10"), (km, 0))
        self.assertEqual(route("LAL", "PHX", "2026-01-10"), (km, 1))

    def test_shared_calendar_comparison(self):
        from sensitivity import portfolio_tail
        self.assertEqual(portfolio_tail(7), (24, 7.03, 49.02))
        self.assertEqual(portfolio_tail(28), (6, 15.61, 104.88))
