"""Check roster events without private captures or network access."""

import csv
import hashlib
import unittest

from ingest import PRIVATE, TEAMS
from trade_history import movements


TEAMS_BY_ID = {1: ("BOS", "Celtics"), 2: ("NYK", "Knicks"), 3: ("CLE", "Cavaliers")}
FIRST = {(42, "some-player"): "2025-01-20"}


def transaction(kind="Trade", day="2025-02-06", old=1, new=2):
    prior, team = TEAMS_BY_ID[old][1], TEAMS_BY_ID[new][1]
    return dict(Transaction_Type=kind, TRANSACTION_DATE=day + "T00:00:00",
                PLAYER_ID=42.0, PLAYER_SLUG="some-playér", TEAM_ID=float(new),
                Additional_Sort=float(old), GroupSort="Trade 123",
                TRANSACTION_DESCRIPTION=f"Team {team} received guard Some Player from Team {prior}.")


class TradeTests(unittest.TestCase):
    def test_requires_prior_participant_matching_id_and_slug(self):
        rows = [transaction(day="2025-01-20"), transaction(day="2025-01-19"),
                dict(transaction(), PLAYER_ID=0), dict(transaction(), PLAYER_ID=43),
                dict(transaction(), PLAYER_SLUG="different-player")]
        trades, changes, audit = movements(rows, FIRST, TEAMS_BY_ID)
        self.assertEqual((trades, changes), ([], []))
        self.assertEqual(audit["unmatched Trade"], 4)

    def test_final_destination_independent_of_input_order(self):
        rows = [transaction(old=2, new=3), transaction(), transaction()]
        moves, changes, _ = movements(rows, FIRST, TEAMS_BY_ID)
        self.assertEqual(moves, [("2025-02-06", 42, "CLE")])
        self.assertFalse(changes)
        conflict = [transaction(), transaction(new=3)]
        self.assertFalse(movements(conflict, FIRST, TEAMS_BY_ID)[0])
        with self.assertRaises(ValueError):
            movements([dict(transaction(), Additional_Sort=3)], FIRST, TEAMS_BY_ID)

    def test_trade_precedes_waive_and_claim(self):
        rows = [transaction("Waive"), transaction(),
                transaction("AwardOnWaivers", day="2025-02-08", new=3),
                transaction("ContractConverted", day="2025-02-09", new=3)]
        moves, changes, _ = movements(rows, FIRST, TEAMS_BY_ID)
        self.assertEqual(moves, [("2025-02-06", 42, "NYK")])
        self.assertEqual(changes, [("2025-02-06", 42, ""), ("2025-02-08", 42, "CLE")])

    def test_signing_duplicates_and_conflicts(self):
        rows = [transaction("Signing"), transaction("Signing")]
        self.assertEqual(movements(rows, FIRST, TEAMS_BY_ID)[1], [("2025-02-06", 42, "NYK")])
        self.assertFalse(movements(rows + [transaction("Waive")], FIRST, TEAMS_BY_ID)[1])

    def test_archives_and_rescission_timing(self):
        for name, expected in (
            ("trades.csv", "bc3d7174c3c7c5a8bc07805771342812a2a8e1cb459e4a5da751ae89d6224568"),
            ("signings.csv", "eb69aaf06dd0bdfcc768cd22d5bbd7d479e4b2874eb61253a7a595aeaaee3e91"),
        ):
            path = PRIVATE.parent / "data" / name
            self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(), expected)
            with path.open(newline="") as stream:
                reader = csv.DictReader(stream)
                self.assertEqual(reader.fieldnames, ["date", "id", "team"])
                rows = [(r["date"], int(r["id"]), r["team"]) for r in reader]
            self.assertEqual(rows, sorted(rows))
            self.assertEqual(len({(d, i) for d, i, _ in rows}), len(rows))
            self.assertEqual({team for _, _, team in rows if team}, TEAMS)
            if name == "trades.csv":
                self.assertTrue(all(team for _, _, team in rows))
                self.assertIn(("2025-02-06", 1631109, "LAL"), rows)
                self.assertIn(("2025-02-09", 1631109, "CHA"), rows)
                self.assertIn(("2025-06-30", 1631109, "PHX"), rows)
