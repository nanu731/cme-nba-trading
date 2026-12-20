import unittest

import numpy as np

from rotation import History, capped_minutes, features, read_reports


def roster(offset):
    # Synthetic prior games. Each player played 30 minutes.
    return [[i + offset, 30, int(i < 5), 14, 12, 4, 4, 1, 4, 3, 1, 1, 2, 0] for i in range(8)]


def fixture():
    box = dict(pts=112, ast=24, reb=40, stl=8, blk=8, tov=16)
    return dict(date="2024-11-01", home="ATL", away="DAL", neutral=False,
                h=box, a=dict(box, pts=110))


class RotationTests(unittest.TestCase):
    def test_minutes_redistribute_even_when_one_player_hits_cap(self):
        minutes = capped_minutes(np.array([50, 10, 10, 10, 10, 10, 0], float))
        self.assertAlmostEqual(sum(minutes), 240)
        self.assertEqual(max(minutes), 48)
        self.assertEqual(minutes[-1], 0)
        self.assertIsNone(capped_minutes(np.ones(4)))

    def test_prior_starts_and_unavailable_player(self):
        hist = History()
        hist.observe(fixture(), roster(1), roster(20))
        prior = hist.rotation('ATL', {})
        self.assertGreater(prior[1], prior[8])
        changed = hist.rotation('ATL', {1: 'Out'})
        self.assertNotIn(1, changed)
        self.assertAlmostEqual(sum(changed.values()), 240)
        self.assertEqual(hist.rotation('ATL', {999: 'Out'}), prior)
        self.assertLess(hist.rotation('ATL', {1: 'Questionable'})[1], prior[1])
        self.assertEqual(hist.rotation('ATL', {}), prior)
        self.assertEqual(hist.continuity('ATL', prior), 1.)
        self.assertEqual(hist.continuity('ATL', changed), .6)

    def test_window_ignores_current_and_future_boxes_and_actual_starters(self):
        games = [fixture(), dict(fixture(), date='2024-11-02'), dict(fixture(), date='2024-11-03')]
        boxes = {g['date']+'|'+t:roster(n) for g in games for t,n in [('ATL',1),('DAL',20)]}
        def run():
            return next(features(games, boxes, {}, [('2024-11-02', 7)]))[2]
        before = run()
        for g in games[1:]:
            boxes[g['date']+'|ATL'] = None
            g['h'] = None
            g['a'] = None
        after = run()
        np.testing.assert_array_equal(before['Rotation'], after['Rotation'])
        np.testing.assert_array_equal(after['NoReports'], after['Rotation'])
        self.assertEqual(len(after['Rotation']), 4)

    def test_latest_team_no_submission_and_future_reports_do_not_change_minutes(self):
        entry = dict(start='2024-11-02', date='2024-11-02', team='ATL', opp='DAL',
                     reported='2024-11-02T09:00', id='1', status='Out')
        self.assertRaises(ValueError, read_reports, [dict(entry, reported='2024-11-02T10:01')])
        self.assertRaises(ValueError, read_reports, [entry,dict(entry, status='Available')])
        self.assertRaises(ValueError, read_reports, [entry,dict(entry, id='2', reported='2024-11-02T09:30')])
        self.assertRaises(ValueError, read_reports, [entry,dict(entry, id='', status='Unsubmitted')])
        self.assertEqual(read_reports([dict(entry, id='', status='Unsubmitted')])[
            ('2024-11-02','2024-11-02','ATL','DAL')].statuses, {})

    def test_latest_team_ownership_after_trade(self):
        hist = History()
        hist.observe(fixture(), roster(1), roster(20))
        hist.observe(dict(fixture(), home='BOS', date='2024-11-02'), roster(8), roster(20))
        self.assertNotIn(8, hist.rotation('ATL', {}))
        self.assertIn(8, hist.rotation('BOS', {}))

    def test_reports_apply_only_to_specified_game_and_both_forecasts(self):
        entry = dict(start='2024-11-02', date='2024-11-02', team='ATL', opp='DAL',
                     reported='2024-11-02T10:00', id='1', status='Out')
        games = [fixture(), dict(fixture(), date='2024-11-02'), dict(fixture(), date='2024-11-03')]
        boxes = {'2024-11-01|ATL': roster(1), '2024-11-01|DAL': roster(20)}
        _, _, rows, audit, _ = next(features(games, boxes, read_reports([entry]), [('2024-11-02', 7)]))
        self.assertEqual([r['out'] for r in audit], [1,0,0,0])
        for i in range(2):
            self.assertFalse(np.array_equal(rows['Rotation'][i], rows['NoReports'][i]))
        np.testing.assert_array_equal(rows['Rotation'][2:], rows['NoReports'][2:])
        np.testing.assert_array_equal(rows['Rotation'][:, :-6], rows['NoMatchup'])
