import unittest

import numpy as np

from depth import Book, Minutes, allocations, loss, role, availability, LEARNED
from rotation import read_reports
from test_rotation import fixture, roster


class DepthTests(unittest.TestCase):
    def setUp(self):
        self.history = Book()
        self.history.observe(fixture(), roster(1), roster(20))
        self.history.fit("2024-11-03")

    def test_transfer_has_one_owner_and_preserves_role(self):
        h = self.history
        h.move("2024-11-02", 1, "DAL", "trade")
        self.assertIn(1, h.pool("ATL", moves=False))
        self.assertNotIn(1, h.pool("ATL"))
        self.assertIn(1, h.pool("DAL"))
        self.assertEqual(role(h, "DAL", 1, True)[0], 30)
        self.assertEqual(h.traded.keys(), {"ATL","DAL"})
        h.move("2024-11-02", 1, "", "signing")
        self.assertNotIn(1, h.pool("DAL"))

    def test_incoming_unknown_and_reactivation(self):
        h = self.history
        h.move("2024-11-02", 90, "ATL", "signing")
        self.assertIn(90, h.pool("ATL"))
        self.assertNotIn(90, h.pool("ATL", moves=False))
        self.assertTrue(np.isfinite(h.production("ATL", {90: 240})).all())
        h.move("2024-11-02", 1, "", "signing")
        h.observe(dict(fixture(), date="2024-11-03"), roster(1), roster(20))
        self.assertIn(1, h.pool("ATL"))

    def test_exact_out_applies_to_one_game_only(self):
        r = dict(start="2024-11-03", date="2024-11-03", team="ATL", opp="DAL",
                 reported="2024-11-03T10:00", id="1", status="Out")
        reports = read_reports([r, dict(r, start="2024-11-04", date="2024-11-04", id="2",
                                        reported="2024-11-04T09:30")])
        recent = availability(reports, "2024-11-03")
        self.assertNotIn(("ATL",2), recent)
        def run(day):
            return allocations(self.history, "ATL", "DAL", "2024-11-03", day,
                               reports, recent, Minutes())
        current, later = run("2024-11-03"), run("2024-11-04")
        self.assertNotIn(1, current["Depth"])
        self.assertIn(1, current["NoHealth"])
        self.assertIn(1, later["Depth"])
        self.assertIn(2, later["Depth"])
        for rotation in current.values():
            self.assertAlmostEqual(sum(rotation.values()),240)
            self.assertLessEqual(max(rotation.values()),48)

    def test_allocation_errors_include_unpredicted_players_and_overtime(self):
        actual = {p:53 for p in range(5)}
        self.assertEqual(loss({p:48 for p in range(1,6)},actual),(48,48))
        self.assertEqual(loss({p:48 for p in actual},actual),(0,0))

    def test_lineup_matters(self):
        h = self.history
        self.assertGreater(role(h, "ATL", 1, True)[1], role(h, "ATL", 8, True)[1])

    def test_same_predictions_until_period_closes(self):
        minutes = Minutes()
        def run():
            return allocations(self.history, "ATL", "DAL", "2024-11-03", "2024-11-04",
                               {}, {}, minutes)
        a = run()
        self.assertEqual(a, run())
        observed = np.array([40,40,40,40,40,20,20,0])
        minutes.close({k:[observed,observed] for k in LEARNED})
        b = run()
        self.assertNotEqual(a["Depth"], b["Depth"])
        self.assertAlmostEqual(sum(b["Depth"].values()),240)
        self.assertEqual(b["Depth"], b["NoHealth"])
        self.assertEqual(b["Rotation"], a["Rotation"])
