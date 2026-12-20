import unittest

from game_ranges import calibrate, prefixes, score


class GameRangesTest(unittest.TestCase):
    def test_same_first_games_no_later_results(self):
        fixtures = [{"date": "2025-01-03", "Paired": -10},
                    {"date": "2025-01-06", "Paired": 5}]
        outcomes = {("2025-01-03", "ATL"): -50, ("2025-01-06", "ATL"): 85,
                    ("2025-01-07", "ATL"): 100}
        self.assertEqual(list(prefixes("ATL", fixtures, outcomes)), [(1, -40), (2, 40)])
        self.assertEqual(list(prefixes("BOS", [], outcomes)), [])
        with self.assertRaises(KeyError):
            list(prefixes("ATL", fixtures, {}))

    def test_no_borrowing_across_counts_or_short_histories(self):
        eligible = [(i % 10, i) for i in range(100)]
        table = calibrate({1: eligible, 2: eligible[:-1], 3: [(1, 10)] * 120})
        self.assertEqual(set(table), {1})
        self.assertEqual(table[1], dict(n=100, starts=10, low=9.9, high=89.1))

    def test_interval_penalty_and_boundaries(self):
        result = score([(-2, -2, 2), (2, -2, 2), (-3, -2, 2), (5, -2, 2)])
        self.assertEqual(result, dict(n=4, coverage=0.5, width=4, loss=14))
        self.assertIsNone(score([]))
