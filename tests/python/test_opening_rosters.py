"""Public snapshot and synthetic checks. No private data or network needed."""
import csv
import hashlib
import unittest
from collections import Counter
from pathlib import Path

from ingest import TEAMS
from opening_rosters import RELEASES, match


def move(day, slug, pid):
    return dict(TRANSACTION_DATE=day + "T00:00:00", PLAYER_SLUG=slug, PLAYER_ID=pid)


class OpeningRosterTests(unittest.TestCase):
    def test_no_ids_from_opening_day_or_later(self):
        day = "2023-10-23"
        names = [("SAS", "Charles Bediako")]
        future = move("2023-10-24", "charles-bediako", 2)
        with self.assertRaises(ValueError):
            match(day, names, [future])
        earlier = move(day, "charles-bediako", 1)
        self.assertEqual(match(day, names, [future, earlier]), [(day, 1, "SAS")])

    def test_reject_bad_teams_duplicates_and_name_collisions(self):
        day = "2024-10-21"
        moves = [move(day, "cameron-johnson", 1)]
        roster = [("BKN", "Cam Johnson")]
        self.assertEqual(match(day, roster, moves), [(day, 1, "BKN")])
        with self.assertRaises(ValueError):
            match(day, [("BRK", "Cam Johnson")], moves)
        with self.assertRaises(ValueError):
            match(day, roster + [("DEN", "Cameron Johnson")], moves)
        with self.assertRaises(ValueError):
            match(day, roster, moves + [move(day, "cameron-johnson", 2)])

    def test_snapshot(self):
        path = Path(__file__).resolve().parents[2] / "data/opening.csv"
        self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(),
                         "09ea2b2d5d2e930b7e38d848f12c5cb16967a43e09786b55eab8d9b54722ac12")
        with path.open() as source:
            rows = list(csv.DictReader(source))
        self.assertEqual(Counter(r["date"] for r in rows), {
            "2022-10-17": 497, "2023-10-23": 525, "2024-10-21": 522, "2025-10-20": 521})
        for year, day in RELEASES.items():
            entries = [r for r in rows if r["date"] == day]
            roster = {int(r["id"]): r["team"] for r in entries}
            self.assertEqual(len(roster), len(entries))
            self.assertEqual(set(roster.values()), TEAMS)
            self.assertGreater(min(roster), 0)
            self.assertEqual(roster[1631119], "OKC")
            self.assertNotIn(1642444, roster)
            # Russell Westbrook switched teams before each of these openings.
            self.assertEqual(roster[201566], {2022: "LAL", 2023: "LAC",
                                              2024: "DEN", 2025: "SAC"}[year])
        self.assertEqual(roster[1642843], "DAL")  # Cooper Flagg, rookie signing.


if __name__ == "__main__":
    unittest.main()
