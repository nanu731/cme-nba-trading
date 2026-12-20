"""Public behavior of the game estimator and rolling predictions."""
import unittest

from forecast import contributions


HOME = dict(pts=110, ast=25, blk=5, reb=44, stl=8, tov=12)
AWAY = dict(pts=108, ast=22, blk=4, reb=40, stl=6, tov=11)


class ScoringTests(unittest.TestCase):
    def test_worked_110_108_example(self):
        self.assertEqual(sum(contributions(HOME, AWAY).values()), 72)

    def test_two_sides_need_independent_steals_and_turnovers(self):
        self.assertEqual(sum(contributions(AWAY, HOME).values()), -75)

    def test_invalid_box_is_not_a_loss(self):
        for box in [dict(HOME, pts=108), dict(HOME, stl=-1), dict(HOME, blk=None),
                    dict(HOME, tov=True), {"pts": 110}]:
            with self.assertRaises(ValueError):
                contributions(box, AWAY)


def game(day, home=HOME, away=AWAY):
    return dict(date=day, home="BOS", away="DEN", h=home, a=away,
                neutral=False, season=2024)


class ProjectionTests(unittest.TestCase):
    def test_schedule_boundary_and_no_future_scores(self):
        from forecast import project
        games = [game("2024-11-01"), game("2024-11-02", None, None),
                 game("2024-11-08", None, None), game("2024-11-09", None, None)]
        output = project(games, "2024-11-02", 7)
        self.assertEqual(output["BOS"]["Form"], 144)
        self.assertEqual(output["DEN"]["Form"], -150)
        self.assertEqual(output["DEN"]["Flat"], 0)
        self.assertEqual(output["BOS"]["games"], 2)
        games[1] = game("2024-11-02", AWAY, HOME)
        self.assertEqual(output, project(games, "2024-11-02", 7))

    def test_adjusted_model_uses_venue_not_future_result(self):
        from forecast import project
        # Alternating hosts win identical games. Team ability is balanced.
        games = []
        for day in range(1, 21):
            row = game(f"2024-11-{day:02d}")
            if day % 2:
                row.update(home="DEN", away="BOS")
            games.append(row)
        future = game("2024-11-21", None, None)
        at_home = project(games + [future], "2024-11-21", 7)
        neutral = project(games + [dict(future, neutral=True)], "2024-11-21", 7)
        self.assertGreater(at_home["BOS"]["Adjusted"], neutral["BOS"]["Adjusted"])
        self.assertAlmostEqual(neutral["BOS"]["Adjusted"], -1.5, delta=1)
        self.assertLess(at_home["DEN"]["Adjusted"], 0)
        self.assertEqual(project(games, "2024-11-21", 7)["DEN"]["Adjusted"], 0)

    def test_paired_model_shares_strength_and_only_sees_scheduled_rest(self):
        from forecast import project
        fixture = game("2024-11-02", None, None)
        source = [game("2024-11-01"), fixture, game("2024-11-03", None, None)]
        output = project(source, "2024-11-02", 7)
        self.assertEqual(output["DEN"]["fixtures"][1]["rest"], 0)
        self.assertAlmostEqual(output["BOS"]["Paired"] + output["DEN"]["Paired"], -6)
        with self.assertRaises(ValueError):
            project([fixture], "2024-11-02", 7)
