"""Reproduce trades.csv and signings.csv with python3 src/trade_history.py.

NBA Stats player movement, retrieved 2026-12-20 (URL below). Original file SHA-256
cb5761c71314e98f2f657cd3c678594601ff4cf8bd12a95083831e65b53efc66.
Keep the capture in private/trade_stats.raw. The live feed changes continually,
so check the study interval independently of later rows and feed order.
Player identities and team codes use SportsDataverse NBA Stats boxes and
schedules, CC BY 4.0, pinned in player_boxes.py.
https://github.com/sportsdataverse/sportsdataverse-data

Use dates strictly before the forecast day. Apply trades then signings for
each day (a player may be waived by the acquiring team). Blank means waived.
No publication times or automatic contract expirations are available here.
"""

import csv
import hashlib
import io
import json
import unicodedata
from collections import Counter, defaultdict
from urllib.request import urlopen

from ingest import PRIVATE, TEAMS
from player_boxes import HASHES, source

URL = "https://stats.nba.com/js/data/playermovement/NBA_Player_Movement.json"
HISTORY_SHA256 = "d83a6707b53d9cbafb5d5da674817916b196c832b1ae89737c77b5d155f40149"


def transactions():
    path = PRIVATE / "trade_stats.raw"
    if path.exists():
        data = path.read_bytes()
    else:
        with urlopen(URL, timeout=60) as response:
            data = response.read()
    rows = [r for r in json.loads(data)["NBA_Player_Movement"]["rows"]
            if "2022-06-01" <= r["TRANSACTION_DATE"] < "2026-05-01"]
    canonical = "\n".join(sorted(json.dumps(r, sort_keys=True) for r in rows))
    if hashlib.sha256(canonical.encode()).hexdigest() != HISTORY_SHA256:
        raise ValueError("NBA player movement history changed. Use the original capture.")
    if not path.exists():
        with path.open("xb") as stream:
            stream.write(data)
    return rows


def slug(value):
    return unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode()


def identities():
    first, teams = {}, {}
    for year in range(2022, 2027):
        schedule_hash, player_hash = HASHES[year]
        schedule = source("nba_stats_schedules", f"nba_schedule_{year}.csv.gz", schedule_hash)
        dates = {r["game_id"]: r["game_date"] for r in schedule
                 if r["season_type"] == "regular-season"}
        for r in source("nba_stats_player_boxscores", f"player_boxscores_{year}.csv", player_hash):
            if r["game_id"] not in dates or r["season_type_id"] != "2" or not r["minutes"]:
                continue
            day = dates[r["game_id"]]
            key = int(r["person_id"]), slug(r["player_slug"])
            first[key] = min(first.get(key, day), day)
            if year == 2022:
                teams[int(r["team_id"])] = r["team_tricode"], r["team_name"]
    if len(teams) != 30 or {team for team, _ in teams.values()} != TEAMS:
        raise ValueError("Incomplete warm-up team mapping")
    return first, teams


def movements(rows, first, teams):
    trades, signings = defaultdict(set), defaultdict(set)
    audit = Counter()
    for r in rows:
        kind = r["Transaction_Type"]
        day, person = r["TRANSACTION_DATE"][:10], int(r["PLAYER_ID"])
        if not person or kind == "ContractConverted":
            continue
        if first.get((person, slug(r["PLAYER_SLUG"])), "9999") >= day:
            audit["unmatched " + kind] += 1
            continue
        team, name = teams[r["TEAM_ID"]]
        description = r["TRANSACTION_DESCRIPTION"]
        if f" {name} " not in description:
            raise ValueError("Mismatched receiving team")
        if kind == "Trade":
            # Additional_Sort holds the sending team ID. Verify it against
            # the text before resolving multi-hop deals on the same date.
            old, old_name = teams[r["Additional_Sort"]]
            if f" {name} received " not in description or not description.endswith(f" {old_name}."):
                raise ValueError("Mismatched trade direction")
            trades[day, person].add((old, team))
            # The feed retained the original deal. Reverse only on the report
            # date https://www.nba.com/news/lakers-hornets-trade-rescinded
            if day == "2025-02-06" and r["GroupSort"] == "Trade 2024038":
                trades["2025-02-09", person].add((team, old))
                audit["rescinded"] += 1
        elif kind in ("Signing", "AwardOnWaivers", "Waive"):
            signings[day, person].add("" if kind == "Waive" else team)
        else:
            raise ValueError(f"Unexpected transaction type {kind}")

    moves, changes = [], []
    for key, legs in sorted(trades.items()):
        destinations = {new for _, new in legs} - {old for old, _ in legs}
        if len(destinations) == 1 and len({old for old, _ in legs}) == len(legs):
            moves.append((*key, destinations.pop()))
            audit["additional legs"] += len(legs) - 1
        else:
            audit["ambiguous trades"] += 1
    for key, choices in sorted(signings.items()):
        if len(choices) == 1:
            changes.append((*key, choices.pop()))
        else:
            audit["ambiguous signings"] += 1
    return moves, changes, audit


def main():
    trades, signings, audit = movements(transactions(), *identities())
    for name, rows in (("trades.csv", trades), ("signings.csv", signings)):
        path = PRIVATE.parent / "data" / name
        stream = io.StringIO()
        writer = csv.writer(stream, lineterminator="\n")
        writer.writerow(("date", "id", "team"))
        writer.writerows(rows)
        data = stream.getvalue().encode()
        if path.exists():
            if path.read_bytes() != data:
                raise ValueError(f"Refusing to overwrite {path}")
        else:
            with path.open("xb") as out:
                out.write(data)
        print(name, len(rows), hashlib.sha256(data).hexdigest())
    print(dict(audit))


if __name__ == "__main__":
    main()
