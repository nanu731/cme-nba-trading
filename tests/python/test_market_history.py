import unittest
from unittest.mock import patch

from depth_score import ALL
from market_history import FIRST, _combine, _dates, _replay, _train
from test_rotation import fixture, roster


class TestMarketHistory(unittest.TestCase):
    def test_closed_windows_and_prior_origins(self):
        dates = _dates("2026-10-20")
        for days, count, last in ((7, 36, "2026-12-13"), (28, 15, "2026-11-22")):
            starts = [start for start, n in dates if n == days and start >= FIRST]
            self.assertEqual((len(starts), starts[0], starts[-1]), (count, FIRST, last))
        self.assertIn(("2026-11-01", 7), dates)
        self.assertIn(("2026-10-20", 28), dates)
        self.assertNotIn(("2026-10-19", 28), dates)

    def test_persistence_uses_separate_report_paths_and_falls_back_to_half(self):
        row = dict(start="2026-11-17", days=28, team="ATL", Paired=1, Rotation=3, RotationSilent=5, Depth=7)
        previous = {("2026-11-16", 28, "ATL"): dict(Paired=1, Rotation=2, RotationSilent=2)}
        _combine(row, previous)
        self.assertEqual((row["Persistence"], row["PersistenceSilent"], row["Blend"]), (2, 3, 6))
        previous["2026-10-20", 28, "ATL"] = dict(Paired=1, Rotation=2, RotationSilent=0)
        _combine(row, previous)
        self.assertEqual((row["Persistence"], row["PersistenceSilent"]), (3, 3))
        previous["2026-10-20", 28, "ATL"] = dict(Paired=1, Rotation=1, RotationSilent=2)
        _combine(row, previous)
        self.assertEqual((row["Persistence"], row["PersistenceSilent"]), (2, 5))

    def setUp(self):
        self.past = [fixture(), dict(fixture(), date="2024-11-02")]
        self.boxes = {g["date"] + "|" + t: roster(pid) for g in self.past
                      for t, pid in (("ATL", 1), ("DAL", 20))}

    @patch("market_history.origins", return_value=[("2024-11-02", 7), ("2024-11-08", 7)])
    def test_rejects_overlapping_training(self, _):
        with self.assertRaisesRegex(ValueError, "Training overlap"):
            _train(self.past, self.boxes, {}, {}, FIRST)

    @patch("market_history.origins", return_value=[("2024-11-02", 7)])
    def test_observed_roster_replaces_stale_transactions(self, _):
        moves = dict(trade=[dict(date="2024-11-03", id=1, team="DAL")])
        book, _, _ = _train(self.past, self.boxes, {}, moves, FIRST)
        self.assertIn(1, book.pool("ATL"))
        self.assertNotIn(1, book.pool("DAL"))

    @patch("market_history.origins", return_value=[("2024-11-02", 7)])
    @patch("market_history._dates", return_value=[(FIRST, 7), ("2026-11-09", 7)])
    @patch("market_history.TEAMS", {"ATL", "DAL"})
    def test_idle_issue_day_and_future_scores_do_not_leak(self, dates, origins):
        game = dict(fixture(), date="2026-11-09")
        before = _replay(self.past, [game], self.boxes, {}, {})
        self.assertEqual(len(before), 4)
        self.assertEqual(set(before[0]), {"start", "days", "team", "games", "actual", "today",
                                        "Persistence", "RotationSilent", "PersistenceSilent", *ALL})
        self.assertIsNone(before[0]["today"])
        self.assertEqual(before[2]["today"], before[2]["Paired"])
        game["h"]["pts"] += 5
        after = _replay(self.past, [game], self.boxes, {}, {})
        for a, b in zip(before, after):
            self.assertNotEqual(a.pop("actual"), b.pop("actual"))
            self.assertEqual(a, b)

    @patch("market_history.origins", return_value=[("2024-11-02", 7)])
    @patch("market_history._dates", return_value=[(FIRST, 7)])
    @patch("market_history.TEAMS", {"ATL", "DAL"})
    def test_cutoff_excludes_tuesday_for_both_sides(self, dates, origins):
        games = [dict(fixture(), date=d) for d in (FIRST, "2026-11-10")]
        rows = _replay(self.past, games, self.boxes, {}, {}, tuesday=True)
        for r in rows:
            self.assertEqual(r["cut"]["Paired"], r["today"])
            self.assertEqual(2 * r["cut"]["actual"], r["actual"])
            self.assertEqual(r["cut"]["date"], "2026-11-10")

    @patch("market_history.origins", return_value=[("2024-11-02", 7)])
    @patch("market_history._dates", return_value=[(FIRST, 7)])
    @patch("market_history.TEAMS", {"ATL", "DAL"})
    def test_lagged_fixed_impact_never_requires_yesterdays_players(self, dates, origins):
        games = [dict(fixture(), date=d) for d in ("2026-11-07", FIRST)]
        with self.assertRaises(KeyError):
            _replay(self.past, games, self.boxes, {}, {}, box_lag=0)
        rows = _replay(self.past, games, self.boxes, {}, {}, box_lag=1)
        self.assertEqual(len(rows), 2)
        self.assertTrue(all(r["games"] == 1 for r in rows))

    def test_only_the_declared_player_lags_are_allowed(self):
        for lag in (-1, 2):
            with self.assertRaisesRegex(ValueError, "player lag"):
                _replay([], [], {}, {}, {}, box_lag=lag)
