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
