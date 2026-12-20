import unittest

from rotation_study import PUBLIC, archived, evaluate, origins, qualifies, snapshot


class StudyTests(unittest.TestCase):
    def test_rescore_archive_including_common_calendar_sensitivity(self):
        rows = archived()
        self.assertEqual(len(rows), 1800)
        results = evaluate(rows)
        self.assertEqual(snapshot(results), PUBLIC.read_text())
        for days, gain, share, n in [("7", 5.5973, .7731, 20), ("28", 19.5861, .9309, 18)]:
            report = results[days]
            self.assertEqual(report["weights"]["Selected"]["Rotation"], 1)
            self.assertTrue(report["qualifies"])
            self.assertAlmostEqual(report["gains"]["Selected"]["Paired"]["gain"], gain, places=4)
            s = report["sensitivity"]
            self.assertEqual(sum(p > r for p, r in s["teams"].values()), n)
            self.assertAlmostEqual(s["finalShare"], share, places=4)
            self.assertLess(s["adjacent"][0], 0)
            self.assertGreater(s["adjacent"][1], 0)
            pairs = [(a, b) for a in rows for b in rows
                     if a["team"] < b["team"] and a["start"] == b["start"]
                     and a["split"] == b["split"] == "test" and a["days"] == b["days"] == int(days)
                     and a["actual"] != b["actual"]]
            correct = sum(.5 if a["Rotation"] == b["Rotation"] else
                          (a["Rotation"] > b["Rotation"]) == (a["actual"] > b["actual"]) for a,b in pairs)
            self.assertEqual(s["orderedPairs"], len(pairs))
            self.assertAlmostEqual(s["pairAccuracy"]["Rotation"], correct / len(pairs))

    def test_complete_blocks_and_reserved_season(self):
        games = [dict(date=f"{year}-11-{day:02d}", season=year)
                 for year in range(2022, 2027) for day in (1, 29)]
        dates = origins(games)
        self.assertEqual(len(dates), 20)
        self.assertEqual(dates["2024-11-22", 7], "validation")
        self.assertEqual(dates["2025-11-01", 28], "test")
        self.assertNotIn(("2025-11-29", 7), dates)
        self.assertNotIn(("2026-11-01", 7), dates)

    def test_screen_needs_weight_size_and_robustness_against_both(self):
        def run(weight=.25, paired=1., team=1., min_gain=.1):
            return qualifies(dict(weights=dict(Selected=dict(Rotation=weight)),
                                  models={m: dict(rmse=100.) for m in ("Paired", "Team")},
                                  gains=dict(Selected={m: dict(gain=g, minGain=min_gain)
                                                       for m, g in (("Paired", paired), ("Team", team))})))
        self.assertTrue(run())
        self.assertFalse(run(weight=0))
        self.assertFalse(run(paired=.99))
        self.assertFalse(run(team=.99))
        self.assertFalse(run(min_gain=0))
