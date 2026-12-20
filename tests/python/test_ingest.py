"""Synthetic boundary checks for the public schedule and team-box import."""

import unittest

from ingest import normalize


class ImportTests(unittest.TestCase):
    def setUp(self):
        self.game = dict(game_id="100", season="2027", season_type="2", game_date="2026-12-18",
                         date="2026-12-19T02:00Z", home_abbreviation="GS", away_abbreviation="NY",
                         home_score="100", away_score="90", neutral_site="false", notes_headline="",
                         status_type_name="STATUS_FINAL", status_type_completed="true")
        common = dict(game_id="100", season="2027", season_type="2", game_date="2026-12-18",
                      assists="20", steals="6", blocks="5", total_turnovers="15",
                      turnovers="13", team_turnovers="2", total_rebounds="43",
                      defensive_rebounds="32", offensive_rebounds="11",
                      field_goals_made="35", three_point_field_goals_made="10")
        self.home = dict(common, team_abbreviation="GS", team_home_away="home",
                         team_score="100", free_throws_made="20")
        self.away = dict(common, team_abbreviation="NY", team_home_away="away",
                         team_score="90", free_throws_made="10")

    def test_eastern_date_and_total_turnovers_once(self):
        game, = normalize([self.game], [self.away, self.home])
        self.assertEqual((game["date"], game["season"], game["home"], game["away"], game["neutral"]),
                         ("2026-12-18", 2026, "GSW", "NYK", False))
        self.assertEqual(game["h"], dict(pts=100, ast=20, stl=6, blk=5, reb=43, tov=15))
        self.assertEqual(game["a"]["pts"], 90)

    def test_after_cutoff_even_later_finals_hide_both_boxes(self):
        later = dict(self.game, game_date="2026-12-19", date="2026-12-20T02:00Z")
        for status, completed in [("STATUS_FINAL", "true"), ("STATUS_SCHEDULED", "false")]:
            game, = normalize([dict(later, status_type_name=status, status_type_completed=completed)],
                              [self.home, self.away])
            self.assertIsNone(game["h"])
            self.assertIsNone(game["a"])

    def test_regular_season_scope(self):
        for change in [dict(season_type="3"), dict(season_type="5"), dict(notes_headline="NBA All-Star Game"),
                       dict(status_type_name="STATUS_POSTPONED"), dict(notes_headline="NBA Cup Championship"),
                       dict(notes_headline="NBA In-Season Tournament Championship")]:
            self.assertEqual(normalize([dict(self.game, **change)], []), [])
        semi = dict(self.game, neutral_site="true", notes_headline="NBA Cup Semifinals")
        self.assertTrue(normalize([semi], [self.home, self.away])[0]["neutral"])

    def test_bad_box_does_not_become_a_zero_or_future_game(self):
        for key, value in [("blocks", ""), ("assists", "-1"), ("steals", "1.2"),
                           ("free_throws_made", "21"), ("team_score", "99"),
                           ("total_turnovers", "13"), ("total_rebounds", "42"),
                           ("team_abbreviation", "NO"), ("game_date", "2026-12-17")]:
            with self.subTest(key=key), self.assertRaises(ValueError):
                normalize([self.game], [dict(self.home, **{key: value}), self.away])

    def test_missing_duplicate_or_inconsistent_input_stops_import(self):
        for boxes in [[self.home], [self.home, self.home, self.away]]:
            with self.assertRaises(ValueError):
                normalize([self.game], boxes)
        for schedule in [[self.game, self.game], [dict(self.game, status_type_completed="false")],
                         [dict(self.game, neutral_site="")], [dict(self.game, date="2026-12-20T02:00Z")]]:
            with self.assertRaises(ValueError):
                normalize(schedule, [self.home, self.away])

    def test_reconciled_but_impossible_counts_are_rejected(self):
        for changes in [dict(total_turnovers="0", team_turnovers="-13"),
                        dict(assists="36"), dict(steals="16")]:
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                normalize([self.game], [dict(self.home, **changes), self.away])

    def test_independent_replacement_checks_player_sum_and_uses_report_total(self):
        # Synthetic shooting lines. IDs and turnover counts identify the scorer report.
        g = dict(self.game, game_id="401704652", season="2025", game_date="2024-10-25",
                 date="2024-10-26T02:00Z", home_abbreviation="POR", away_abbreviation="NO")
        common = dict(game_id="0022400086", season="2025", season_type_id="2",
                      rebounds_total="43", rebounds_defensive="32", rebounds_offensive="11",
                      field_goals_made="35", three_pointers_made="10",
                      assists="20", steals="6", blocks="5")
        home = dict(common, team_tricode="POR", side="home", points="100",
                    turnovers="19", free_throws_made="20")
        away = dict(common, team_tricode="NOP", side="away", points="90",
                    turnovers="14", free_throws_made="10")
        game, = normalize([g], [], [home, away])
        self.assertEqual((game["h"]["tov"], game["a"]["tov"]), (20, 14))
        with self.assertRaises(ValueError):
            normalize([g], [], [dict(home, turnovers="20"), away])
