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
        scores = {("2024-10-08", "BOS"): (3, "unknown")}
        result = audit([prior], [row], scores, 7)
        self.assertEqual(result["teams"]["BOS"]["coverage"], 0)
        self.assertEqual(result["context"]["less rest"]["bias"], 2)
        self.assertEqual(result["halfAdjusted"], 0)
        with self.assertRaisesRegex(ValueError, "Calibration"):
            audit([prior], [row], scores, 28)
