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
