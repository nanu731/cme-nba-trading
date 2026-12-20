"""Build private/players.json.gz with python3 src/player_boxes.py (research only).

SportsDataverse NBA Stats schedules and player boxes, CC BY 4.0
https://github.com/sportsdataverse/sportsdataverse-data
Restricted to basketball.json.gz finals, keyed by Eastern date|NBA tricode.
Each line is [NBA person ID, minutes, starter, PTS, FGA, FTA, 3PA, ORB, DRB,
AST, STL, BLK, TOV, signed plus-minus]. Use only after that game day.
"""

import csv
import gzip
import hashlib
import io
import json
from collections import Counter, defaultdict
from urllib.request import urlopen

from ingest import PRIVATE, RELEASES


PLAYERS_SHA256 = "9be87001b42d9deb765a0888b2eb15a467ff7d220c05ed529e42c100f52feb6b"

# End year -> NBA schedule and player box SHA-256, checked against the GitHub
# release asset digests. The publisher can replace files, so retain the inputs.
HASHES = {
    2022: ("a4d8b1131e385f41d727aef36f0ef5812462839c7a2bf6ed02e82e79a7edc645",
           "8d2960d33fd0a9c787f00da915ccb74419d5d46e2d7dddf05a9d93ed9f9f6b40"),
    2023: ("0fdd89e948db501e04a1782ae3bf7d6c239bbe8c2d883386b333c5fb7858166a",
           "33bd3f9813429d2f3a57e4453196e734b5ddcc99c7e1be09c4a616cfd1ea628d"),
    2024: ("b44f928855750ed16ad92548c1d9a659c263e550fa058839e7da89adec4daa5b",
           "7a2a57f37309a067d77fd3acd72b70aeb71366006b41e8c9a3544c4f7ea03e27"),
    2025: ("f70981dc5ec4cce5810cc9cabdf16c69ba45ffd2f96b30c6d149ac97f0035267",
           "71645d3569e0c0a94e51d136c6454f20d59d70f4b518c62c6bbbdb9e905cb7c0"),
    2026: ("5c8e431d9c83f7553baaac04f99966c0a3c730ba994c7ffda85320126b7b61f4",
           "decaee33440ec8bd26d21152d61b4b69970bed45c3d07ede42f2700b7bd364e7"),
    2027: ("0abce4e8a9a37c8381c52bc522f0f22f74977d39fb06a0e856a6623fd2fe9739",
           "a0a313f14968f52f240d287622794b2b60b0bdf7fe0492bb811b9f8f25898b4f"),
}
COUNTS = ("points", "field_goals_attempted", "free_throws_attempted",
          "three_pointers_attempted", "rebounds_offensive", "rebounds_defensive",
          "assists", "steals", "blocks", "turnovers")


def source(tag, name, expected):
    path = PRIVATE / ("player_" + name if tag == "nba_stats_schedules" else name)
    cached = path.exists()
    if cached:
        data = path.read_bytes()
    else:
        with urlopen(f"{RELEASES}{tag}/{name}", timeout=60) as response:
            data = response.read()
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError(f"{name} differs from the frozen release. Use the original capture.")
    if not cached:
        with path.open("xb") as stream:
            stream.write(data)
    if name.endswith(".gz"):
        data = gzip.decompress(data)
    return csv.DictReader(io.StringIO(data.decode("utf-8-sig"), newline=""))


def player(row):
    person, position = int(row["person_id"]), row["position"]
    # Rounded times such as 33:60 must carry into the next minute.
    mins, secs = map(int, row["minutes"].split(":"))
    pm = float(row["plus_minus_points"])
    stats = [int(row[k]) for k in COUNTS]
    pts, fga, fta, threes, orb, drb = stats[:6]
    fg, three, ft = (int(row[k]) for k in
                     ("field_goals_made", "three_pointers_made", "free_throws_made"))
    if (person <= 0 or position not in ("F", "G", "C", "") or mins < 0
            or not 0 <= secs <= 60 or not pm.is_integer() or min(stats) < 0
            or not 0 <= three <= threes <= fga or not 0 <= fg-three <= fga-threes
            or not 0 <= ft <= fta or 2*fg + three + ft != pts
            or orb + drb != int(row["rebounds_total"])):
        raise ValueError(f"Invalid player box for {person} in {row['game_id']}")
    return [person, (mins*60 + secs) / 60, int(bool(position)), *stats, int(pm)]


def normalize(games, schedule, boxes):
    """Require matched dates, opponents, scores and full rotations on both sides."""
    finals = {(g["date"], g["home"], g["away"]): g for g in games if g["h"] is not None}
    matched = {}
    for row in schedule:
        if row["season_type"] != "regular-season":
            continue
        key = (row["game_date"], row["home_team_abbreviation"], row["away_team_abbreviation"])
        if key not in finals:
            continue
        g, gid = finals[key], row["game_id"]
        if (not gid or gid in matched or int(row["season"]) != g["season"] + 1
                or int(row["home_pts"]) != g["h"]["pts"] or int(row["away_pts"]) != g["a"]["pts"]):
            raise ValueError(f"NBA schedule does not match frozen game {key}")
        matched[gid] = g
    if len(matched) != len(finals):
        raise ValueError("Expected one NBA schedule match per frozen final")

    teams = defaultdict(list)
    for row in boxes:
        gid = row["game_id"]
        # Blank minutes mark inactive players. An explicit 0:00 can carry
        # counted stats. Some DNP comments conflict with actual playing time.
        if gid not in matched or row["season_type_id"] != "2" or not row["minutes"]:
            continue
        g, side = matched[gid], row["side"]
        if (side not in ("home", "away") or row["team_tricode"] != g[side]
                or int(row["season"]) != g["season"] + 1):
            raise ValueError(f"Player assigned to wrong team or season in {gid}")
        teams[gid, side].append(player(row))

    result, differences = {}, Counter()
    for gid, g in matched.items():
        seen = set()
        duration = None
        for side, other in (("home", "away"), ("away", "home")):
            key = g["date"] + "|" + g[side]
            lines = sorted(teams[gid, side])
            ids = {p[0] for p in lines}
            if key in result or seen & ids or len(ids) != len(lines):
                raise ValueError(f"Duplicate team or player in {gid}")
            seen.update(ids)
            # Each overtime adds five minutes per player on court. Allow the
            # small discrepancy from individual times rounded to seconds.
            seconds = round(sum(p[1] for p in lines) * 60)
            length = 48 + 5 * round((seconds - 240*60) / (25*60))
            if (length < 48 or duration not in (None, length)
                    or abs(seconds - length*5*60) > 5 or any(p[1] > length for p in lines)
                    or sum(p[2] for p in lines) != 5):
                raise ValueError(f"Invalid minutes or starters for {key}")
            duration = length
            totals = [sum(column) for column in zip(*lines)]
            team = g[side[0]]
            if totals[3] != team["pts"]:
                raise ValueError(f"Player points disagree for {key}")
            # Keep reported stats. Flag discrepancies against the frozen team
            # feed. Player turnovers normally omit unassigned team turnovers.
            margin = team["pts"] - g[other[0]]["pts"]
            differences["plus_minus"] += totals[-1] != 5 * margin
            differences["excess_tov"] += totals[12] > team["tov"]
            differences["reb"] += totals[7] + totals[8] != team["reb"]
            for i, attr in enumerate(("ast", "stl", "blk"), 9):
                differences[attr] += totals[i] != team[attr]
            result[key] = lines
    return result, differences


def main():
    PRIVATE.mkdir(exist_ok=True)
    raw = gzip.decompress((PRIVATE.parent / "data/basketball.json.gz").read_bytes())
    manifest = json.loads((PRIVATE.parent / "data/sources.json").read_bytes())
    if hashlib.sha256(raw).hexdigest() != manifest["games_sha256"]:
        raise ValueError("Frozen games hash mismatch")
    games = json.loads(raw)
    players, audit = {}, Counter()
    for year, (schedule_hash, player_hash) in HASHES.items():
        schedule = source("nba_stats_schedules", f"nba_schedule_{year}.csv.gz", schedule_hash)
        boxes = source("nba_stats_player_boxscores", f"player_boxscores_{year}.csv", player_hash)
        rows, differences = normalize([g for g in games if g["season"] == year-1], schedule, boxes)
        players.update(rows)
        audit.update(differences)
    if len(players) != 2 * sum(g["h"] is not None for g in games):
        raise ValueError("Incomplete player coverage")
    data = json.dumps(players, sort_keys=True, separators=(",", ":")).encode()
    if hashlib.sha256(data).hexdigest() != PLAYERS_SHA256:
        raise ValueError("Player boxes differ from the frozen conversion")
    path = PRIVATE / "players.json.gz"
    if path.exists():
        if gzip.decompress(path.read_bytes()) != data:
            raise ValueError(f"Refusing to overwrite {path}")
    else:
        with path.open("xb") as stream:
            stream.write(gzip.compress(data, mtime=0))
    print(f"{len(players)} team boxes, {sum(map(len, players.values()))} participants, "
          f"SHA-256 {PLAYERS_SHA256}")
    print("Team discrepancies:", dict(audit))


if __name__ == "__main__":
    main()
