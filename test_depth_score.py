import json
import unittest

from depth_score import qualifies, score
from rotation_study import PUBLIC, archived


def fixture():
    """A perfect synthetic forecast to test the evaluator against the real controls."""
    rows = []
    for r in archived():
        g = r["games"]
        row = {k: r[k] for k in ("split", "days", "start", "team", "actual", "games")}
        row.update(Depth=r["actual"], NoMoves=r["Rotation"], NoHealth=0, Roster=0,
                   missOld=50 * g, missNew=30 * g, overOld=25 * g, overNew=15 * g,
                   tradeGames=g if r["team"] == "ATL" else 0)
        rows.append({k: str(v) for k, v in row.items()})
    return rows


class DepthScoreTests(unittest.TestCase):
    def test_matches_frozen_controls_and_calendar_in_reverse_order(self):
        reports = score(fixture()[::-1])
        json.dumps(reports, allow_nan=False)
        frozen = json.loads(PUBLIC.read_text())
        for days, blocks in [("7", 24), ("28", 6)]:
            r = reports[days]
            self.assertTrue(r["qualifies"])
            self.assertEqual((r["wins"], r["teamWins"]), (blocks, 30))
            self.assertEqual(r["models"]["Rotation"], r["models"]["Selected"])
            self.assertEqual(r["models"]["Paired"], r["models"]["Team"])
            self.assertEqual(r["models"]["NoMoves"], r["models"]["Rotation"])
            for model, stats in frozen[days]["models"].items():
                for metric, value in stats.items():
                    self.assertAlmostEqual(r["models"][model][metric], value, places=4)
            self.assertEqual([p["n"] for p in r["phases"]], [10 * blocks] * 3)
            self.assertEqual([p["n"] for p in r["periods"]], [5 * blocks] * 6)
            self.assertEqual([p["n"] for p in r["omitted"]], [25 * blocks] * 6)
            last = r["omitted"][-1]
            self.assertEqual((last["start"], last["end"]), ("2026-03-10", "2026-04-06"))
            for i, m in enumerate(("Paired", "Rotation")):
                self.assertAlmostEqual(last[m], frozen[days]["sensitivity"]["earlierRmse"][i])
                self.assertAlmostEqual(r["teams"]["ATL"][m], frozen[days]["sensitivity"]["teams"]["ATL"][i], places=4)
            self.assertEqual(r["trade"]["n"], blocks)
            self.assertEqual(r["noTrade"]["n"], 29 * blocks)
            self.assertEqual(r["trade"]["models"]["Rotation"]["rmse"], r["teams"]["ATL"]["Rotation"])
            self.assertEqual(r["minutes"], dict(games=2354, missOld=50, missNew=30, overOld=25, overNew=15))
            self.assertEqual(r["validationMinutes"]["games"], 2350)

    def test_blend_uses_validation_only_and_prefers_rotation_on_ties(self):
        rows = fixture()
        for r in rows:
            r["tradeGames"] = "0"
            if r["split"] == "validation":
                # Tied at seven days. Opposite errors at 28 days favor an equal blend.
                r["Depth"] = (r["NoMoves"] if r["days"] == "7" else
                              str(2 * int(r["actual"]) - float(r["NoMoves"])))
        reports = score(rows)
        for days, weight in (("7", 0), ("28", .5)):
            r = reports[days]
            self.assertEqual(r["depthWeight"], weight)
            self.assertTrue(r["qualifies"])
            self.assertEqual(r["trade"]["n"], 0)
            self.assertIsNone(r["trade"]["minutes"]["missNew"])
            for p in [r["teams"]["ATL"], *r["phases"], *r["periods"], *r["omitted"]]:
                self.assertAlmostEqual(p["Blend"], (1 - weight) * p["Rotation"])
            self.assertAlmostEqual(r["models"]["Blend"]["rmse"],
                                   (1 - weight) * r["models"]["Rotation"]["rmse"])

    def test_rejects_missing_duplicate_and_inconsistent_windows(self):
        rows = fixture()
        for sample in (rows[:-1], rows + rows[:1]):
            with self.assertRaises(ValueError):
                score(sample)
        for k, v in (("actual", "0"), ("games", "5"), ("team", "XXX"), ("NoHealth", "nan"),
                     ("missOld", "-1"), ("missNew", "9999"), ("overNew", "121"),
                     ("tradeGames", "2"), ("tradeGames", "5")):
            with self.subTest(field=k), self.assertRaises(ValueError):
                score([dict(rows[0], **{k: v}), *rows[1:]])

    def test_screen_requires_every_condition_and_both_controls(self):
        for ref in ("Rotation", "Paired"):
            models = {m: dict(rmse=100) for m in ("Rotation", "Paired")}
            models["Depth"] = dict(rmse=99)
            better = dict(Depth=80, Rotation=100, Paired=100)
            tie = dict(better, **{ref: 80})
            report = dict(models=models, phases=[better], omitted=[better],
                          minutes=dict(missOld=40, missNew=39))
            self.assertTrue(qualifies(report))
            for key in ("phases", "omitted"):
                self.assertFalse(qualifies(dict(report, **{key: [better, tie]})))
            self.assertFalse(qualifies(dict(report, minutes=dict(missOld=40, missNew=40))))
            models[ref]["rmse"] = 99.99
            self.assertFalse(qualifies(report))
