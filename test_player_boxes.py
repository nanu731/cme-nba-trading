"""Synthetic fixtures for the player import. No network or private inputs."""

import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from player_boxes import normalize, player, source


class PlayerBoxTests(unittest.TestCase):
    def setUp(self):
        totals = dict(ast=20, reb=40, stl=5, blk=5, tov=12)
        self.game = dict(date="2026-11-01", season=2026, home="BOS", away="NYK",
                         h=dict(totals, pts=100), a=dict(totals, pts=90))
        self.schedule = dict(game_date=self.game["date"], season="2027", game_id="0022600100",
                             season_type="regular-season", home_team_abbreviation="BOS",
                             away_team_abbreviation="NYK", home_pts="100", away_pts="90")
        common = dict(game_id=self.schedule["game_id"], season="2027", season_type_id="2",
                      minutes="48:00", field_goals_attempted="14", three_pointers_made="2",
                      three_pointers_attempted="6", free_throws_made="2", free_throws_attempted="3",
                      rebounds_offensive="1", rebounds_defensive="7", rebounds_total="8",
                      assists="4", steals="1", blocks="1", turnovers="2")
        home = dict(common, side="home", team_tricode="BOS", points="20",
                    field_goals_made="8", plus_minus_points="10.0")
        away = dict(common, side="away", team_tricode="NYK", points="18",
                    field_goals_made="7", plus_minus_points="-10.0")
        self.rows = [dict(team, position=role, person_id=str(i))
                     for team, start in ((home, 1), (away, 6))
                     for i, role in enumerate("FFCGG", start)]

    def test_only_matched_finals_and_recorded_appearances(self):
        future = dict(self.game, date="2026-11-03", h=None, a=None)
        later = dict(self.schedule, game_date=future["date"], game_id="later")
        extra = [dict(self.rows[0], minutes=""), dict(self.rows[0], game_id="later"),
                 dict(self.rows[0], season_type_id="4")]
        boxes, audit = normalize([self.game, future], [later, self.schedule],
                                 reversed(self.rows + extra))
        self.assertEqual(set(boxes), {"2026-11-01|BOS", "2026-11-01|NYK"})
        self.assertEqual(boxes["2026-11-01|NYK"][0],
                         [6, 48.0, 1, 18, 14, 3, 6, 1, 7, 4, 1, 1, 2, -10])
        self.assertFalse(any(audit.values()))

    def test_rounded_times_zero_second_participants_and_reported_discrepancies(self):
        self.rows[0]["minutes"] = "47:60"
        bench = dict(self.rows[0], minutes="0:00", position="", person_id="11",
                     points="0", field_goals_made="0", three_pointers_made="0",
                     free_throws_made="0", plus_minus_points="-2.0", field_goals_attempted="0",
                     three_pointers_attempted="0", free_throws_attempted="0", turnovers="0",
                     rebounds_offensive="0", rebounds_defensive="1", rebounds_total="1",
                     blocks="0", steals="0", assists="0")
        boxes, audit = normalize([self.game], [self.schedule], self.rows + [bench])
        home = boxes["2026-11-01|BOS"]
        self.assertEqual(home[0][1], 48)
        self.assertEqual(home[-1][:3], [11, 0.0, 0])
        self.assertEqual(home[-1][-1], -2)
        self.assertEqual(audit["plus_minus"], 1)
        self.assertEqual(audit["reb"], 1)

    def test_overtime_must_match_both_sides(self):
        rows = [dict(row, minutes="53:00") for row in self.rows]
        boxes, _ = normalize([self.game], [self.schedule], rows)
        self.assertEqual(sum(p[1] for p in boxes["2026-11-01|NYK"]), 265)
        with self.assertRaises(ValueError):
            normalize([self.game], [self.schedule], rows[:5] + self.rows[5:])

    def test_missing_duplicate_or_unmatched_schedule(self):
        for schedule in [[], [self.schedule] * 2, [dict(self.schedule, away_pts="91")],
                         [dict(self.schedule, game_date="2026-11-02")],
                         [dict(self.schedule, season_type="nba-cup")],
                         [dict(self.schedule, home_team_abbreviation="NYK")]]:
            with self.subTest(schedule=schedule), self.assertRaises(ValueError):
                normalize([self.game], schedule, self.rows)

    def test_wrong_team_duplicate_person_invalid_rotation_and_scoring(self):
        for change in [dict(team_tricode="NYK"), dict(season="2026"), dict(position=""),
                       dict(minutes="47:00"), dict(person_id="2"), dict(person_id="6"),
                       dict(points="18", field_goals_made="7")]:
            with self.subTest(change=change), self.assertRaises(ValueError):
                rows = [dict(self.rows[0], **change)] + self.rows[1:]
                normalize([self.game], [self.schedule], rows)

    def test_invalid_individual_stats(self):
        for change in [dict(minutes="5:61"), dict(assists="-1"), dict(points="19"),
                       dict(plus_minus_points="1.5"), dict(three_pointers_attempted="1"),
                       dict(rebounds_total="7"), dict(person_id="0")]:
            with self.subTest(change=change), self.assertRaises(ValueError):
                player(dict(self.rows[0], **change))

    def test_revised_input_is_rejected_and_preserved(self):
        with TemporaryDirectory() as folder, patch("player_boxes.PRIVATE", Path(folder)):
            path = Path(folder) / "boxes.csv"
            path.write_bytes(b"revised")
            with self.assertRaisesRegex(ValueError, "frozen release"):
                source("nba_stats_player_boxscores", path.name, "0" * 64)
            self.assertEqual(path.read_bytes(), b"revised")


if __name__ == "__main__":
    unittest.main()
