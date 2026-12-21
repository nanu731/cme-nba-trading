import json
import unittest

from blend_study import INPUTS, ROOT, archive, matched, render
from matchup_study import SUMMARY, evaluate, forecast_pairs, weights


class MatchupStudyTests(unittest.TestCase):
    def test_only_the_opener_uses_shared_weights(self):
        # Market openers are +60 and -40. Rotation agrees on the signed half-gap
        # of +50, while Depth and NoMoves each differ from Market by 100.
        left = dict(game_id="1", start="2026-11-08", days="7", team="LAC", opp="NOP",
                    actual="0", Market="77", Paired="20", Rotation="61", Depth="-22", NoMoves="153")
        right = dict(left, team="NOP", opp="LAC", Market="-34", Paired="10",
                     Rotation="-19", Depth="56", NoMoves="-133")
        lines = [INPUTS.read_text().splitlines()[0], "1,2026-11-08,7,NOP,-49,-141,58,4",
                 "1,2026-11-08,7,LAC,51,159,-42,3"]
        rows = matched([left, right], lines)
        example = forecast_pairs(rows)["7"]
        expected = dict(Market=.75, Rotation=.125, Depth=.0625, NoMoves=.0625)
        self.assertEqual(example["weights"], expected)
        self.assertEqual(example["estimates"], [66.6875, -29.3125])
        for row, later, opener, fixed, market in zip(rows, [8, 12], [58.6875, -41.3125],
                                                     [59, -41], [60, -40]):
            self.assertAlmostEqual(row["forecasts"]["Matchup"], later + opener)
            self.assertAlmostEqual(row["forecasts"]["Fixed"], later + fixed)
            self.assertAlmostEqual(row["forecasts"]["EqualSplice"], later + market)

    def test_even_game_cap_and_reversed_sides(self):
        first = dict(Market=0, Rotation=0, NoMoves=0, Depth=0)
        self.assertEqual(weights(first, first), dict(Market=.5, Rotation=1/6, NoMoves=1/6, Depth=1/6))
        second = dict(first, Market=300, NoMoves=-50)
        self.assertEqual(weights(first, second), dict(Market=1, Rotation=0, NoMoves=0, Depth=0))
        second["Market"] = -55
        self.assertEqual(weights(first, second), weights(second, first))
        self.assertAlmostEqual(sum(weights(first, second).values()), 1)

    def test_game_and_horizon_require_two_distinct_reciprocal_teams(self):
        a, b = matched(archive(), INPUTS.read_text().splitlines())[:2]
        for rows in ([a], [a, b, a], [a, dict(b, opp=b["team"])], [a, dict(b, days="28")],
                     [a, dict(b, game_id="other")], [a, dict(b, start="2026-11-09")],
                     [dict(a, opp=a["team"])] * 2,
                     [a, dict(b, forecasts=dict(b["forecasts"], Market=float("nan")))]):
            with self.assertRaises(ValueError):
                forecast_pairs(rows)

    def test_all_prior_scores_and_samples_are_unchanged(self):
        result = evaluate()
        self.assertEqual(render(result), SUMMARY.read_text())
        previous = json.loads((ROOT / "web/blends.json").read_text())
        for days, checks in (("7", 30), ("28", 9)):
            report, prior = result[days], previous[days]
            self.assertEqual(report["leaveWeekOut"], dict(checks=checks, beatLeader=0, beatFixed=0))
            self.assertEqual(report["bestOverall"], prior["bestOverall"])
            self.assertAlmostEqual(sum(report["example"]["weights"].values()), 1)
            for label in ([None, "november", "december"] if days == "7" else [None]):
                sample = report[label] if label else report
                control = prior[label] if label else prior
                for key in ("games", "eligible", "dates"):
                    self.assertEqual(sample[key], control[key])
                self.assertEqual(sample["models"].keys() - control["models"].keys(),
                                 {"Matchup", "Fixed", "EqualSplice"})
                for model, metrics in control["models"].items():
                    self.assertEqual(sample["models"][model], metrics)
                self.assertEqual(sample["bestOverall"],
                                 min(sample["models"], key=lambda m: sample["models"][m]["rmse"]))
