import unittest

import numpy as np

from depth import Book, Minutes
from depth_study import advance, timeline, forecast_block, close_block, evaluate, snapshot, SUMMARY
from test_rotation import fixture, roster


class TestWalk(unittest.TestCase):
    def test_archived_replay(self):
        report = evaluate()
        self.assertEqual(SUMMARY.read_text(), snapshot(report))
        for days, expected, pair in (("7", 181.353, .700163), ("28", 474.439, .756705)):
            r = report[days]
            self.assertAlmostEqual(r["models"]["Depth"]["rmse"],expected,places=3)
            self.assertAlmostEqual(r["pairAccuracy"]["Rotation"],pair,places=6)
            self.assertEqual(sum(p["minutes"]["games"] for p in r["periods"]),2354)
            self.assertFalse(r["qualifies"])

    def setUp(self):
        self.boxes = {"2024-11-01|ATL":roster(1), "2024-11-01|DAL":roster(20)}

    def test_order_and_date_only_moves(self):
        trade = dict(date="2024-11-02", id=1, team="DAL")
        moves = dict(signing=[dict(trade,team="")],trade=[trade])
        events = timeline([fixture()],moves)
        h = Book()
        pending = advance(h,events,next(events),"2024-11-02",self.boxes)
        self.assertIn(1,h.pool("ATL"))
        advance(h,events,pending,"2024-11-03",self.boxes)
        self.assertNotIn(1,h.pool("ATL"))
        self.assertNotIn(1,h.pool("DAL"))
        self.assertEqual(set(h.traded),{"ATL","DAL"})

    def test_same_day_final_before_waiver(self):
        moves = dict(signing=[dict(date="2024-11-01",id=1,team="")])
        events = timeline([fixture()],moves)
        h = Book()
        advance(h,events,next(events),"2024-11-02",self.boxes)
        self.assertNotIn(1,h.pool("ATL"))
        self.assertIn(1,h.pool("ATL",False))

    def test_trade_day_debut_counts_both_teams(self):
        h = Book()
        h.move("2024-10-31",1,"BOS","signing")
        events = timeline([fixture()],dict(trade=[dict(date="2024-11-01", id=1, team="ATL")]))
        advance(h,events,next(events),"2024-11-02",self.boxes)
        self.assertEqual(set(h.traded),{"BOS","ATL"})

    def test_roster_replaces_former_club_but_keeps_player_history(self):
        h = Book()
        events = iter([("2024-11-01","game",fixture()),("2024-11-02","opening",{1:"DAL", 100:"ATL"})])
        advance(h,events,next(events),"2024-11-03",self.boxes)
        self.assertEqual(h.pool("ATL"),[100])
        self.assertEqual(h.pool("DAL"),[1])
        self.assertIn(1,h.appearances)
        with self.assertRaises(ValueError):
            timeline([],{"opening":[dict(date="2024-11-02",id=1,team="DAL")]})

    def test_unavailable_later_updates_and_ablation(self):
        h = Book()
        events = timeline([fixture()],dict(trade=[dict(date="2024-11-02", id=1, team="DAL")]))
        pending = advance(h,events,next(events),"2024-11-02",self.boxes)
        h.fit("2024-11-02")
        schedule = [("2024-11-03","ATL","DAL",True)]
        x,audit = forecast_block(h,"2024-11-02",schedule,{},Minutes())
        self.assertIn(1,audit[0][-1]["Depth"])
        self.assertNotIn(1,audit[1][-1]["Depth"])
        np.testing.assert_array_equal(x["Depth"],x["NoMoves"])
        advance(h,events,pending,"2024-11-03",self.boxes)
        learner = Minutes()
        _,audit = forecast_block(h,"2024-11-03",schedule,{},learner)
        self.assertNotIn(1,audit[0][-1]["Depth"])
        self.assertIn(1,audit[0][-1]["NoMoves"])
        self.assertIn(1,audit[1][-1]["Depth"])
        self.assertFalse(learner.coef)
        close_block(audit,{"2024-11-03|ATL":roster(1),"2024-11-03|DAL":roster(20)},learner)
        self.assertTrue(learner.coef)
