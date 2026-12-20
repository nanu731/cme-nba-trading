"""Build private/games.json with python3 src/ingest.py. Python 3.9+, no API key.

SportsDataverse (https://github.com/sportsdataverse/sportsdataverse-data,
CC BY 4.0) publishes ESPN schedules and team boxes by season END year. Reuse
local copies, fetching only absent files. Keep the CSVs with sources.json to
reproduce this snapshot because the publisher can revise the release assets.
"""

import csv
import hashlib
import json
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path
from urllib.request import urlopen
from zoneinfo import ZoneInfo


PRIVATE = Path(__file__).resolve().parents[1] / "private"
RELEASES = "https://github.com/sportsdataverse/sportsdataverse-data/releases/download/"
CUTOFF = "2026-12-18"
EASTERN = ZoneInfo("America/New_York")
TEAMS = set("ATL BOS BKN CHA CHI CLE DAL DEN DET GSW HOU IND LAC LAL MEM MIA MIL "
            "MIN NOP NYK OKC ORL PHI PHX POR SAC SAS TOR UTA WAS".split())
ALIASES = dict(GS="GSW", NY="NYK", NO="NOP", SA="SAS", UTAH="UTA", WSH="WAS")

# Eight ESPN games failed shooting or turnover validation. Replace both
# sides using NBA Stats traditional boxes. Their turnovers omit team
# turnovers. The pairs are (player sum, total) from TO and TOT TO on each
# scorer report, or as noted from the play log and summary.
REPLACEMENTS = {
    # https://github.com/sportsdataverse/sportsdataverse-data/releases/download/nba_stats_pbp/nba_play_by_play_2023.csv.gz
    # Game 0022200461 finishes with T12 and T14 in the turnover descriptions.
    "401468616": ("0022200461", "2022-12-20", {"UTA": (12, 12), "DET": (14, 14)}),
    # https://statsdmz.nba.com/pdfs/20241025/20241025_NOPPOR.pdf
    "401704652": ("0022400086", "2024-10-25", {"NOP": (14, 14), "POR": (19, 20)}),
    # https://www.nba.com/game/den-vs-por-0022400371 (both TTOV are zero)
    "401704937": ("0022400371", "2024-12-19", {"DEN": (11, 11), "POR": (10, 10)}),
    # https://statsdmz.nba.com/pdfs/20250105/20250105_SACGSW.pdf
    "401705058": ("0022400492", "2025-01-05", {"SAC": (15, 16), "GSW": (22, 22)}),
    # https://statsdmz.nba.com/pdfs/20251022/20251022_PHIBOS.pdf
    "401809936": ("0022500083", "2025-10-22", {"PHI": (14, 14), "BOS": (11, 11)}),
    # https://statsdmz.nba.com/pdfs/20251201/20251201_CHIORL_book.pdf#page=1
    "401810169": ("0022500314", "2025-12-01", {"CHI": (20, 21), "ORL": (17, 18)}),
    # https://statsdmz.nba.com/pdfs/20260120/20260120_LACCHI.pdf
    "401810469": ("0022500614", "2026-01-20", {"LAC": (16, 16), "CHI": (12, 12)}),
    # https://statsdmz.nba.com/pdfs/20260410/20260410_PHIIND.pdf
    "401811030": ("0022501175", "2026-04-10", {"PHI": (8, 8), "IND": (21, 21)}),
}


def team(code):
    code = ALIASES.get(code, code)
    if code not in TEAMS:
        raise ValueError(f"Unknown NBA team {code!r}")
    return code


def box(row, game, side, totals=None):
    def count(key):
        value = row.get(key)
        if not value or not value.isdecimal():
            raise ValueError(f"Invalid {key} for {game['game_id']} {side}")
        return int(value)

    code = team(game[side + "_abbreviation"])
    if totals is None:
        if (row["game_date"] != game["game_date"] or row["season_type"] != "2"
                or team(row["team_abbreviation"]) != code):
            raise ValueError("ESPN box does not match schedule")
        pts, reb, tov = count("team_score"), count("total_rebounds"), count("total_turnovers")
        rebounds = count("offensive_rebounds") + count("defensive_rebounds")
        if tov != count("turnovers") + count("team_turnovers"):
            raise ValueError("ESPN turnover counts disagree")
    else:
        if (row["team_tricode"] != code or row["season_type_id"] != "2"
                or code not in totals or count("turnovers") != totals[code][0]):
            raise ValueError("NBA replacement does not match scorer report")
        pts, reb, tov = count("points"), count("rebounds_total"), totals[code][1]
        rebounds = count("rebounds_offensive") + count("rebounds_defensive")
    made, assists = count("field_goals_made"), count("assists")
    threes = count("three_pointers_made" if totals else "three_point_field_goals_made")
    shooting = 2 * made + count("free_throws_made") + threes
    if (row["season"] != game["season"] or reb != rebounds or pts != shooting
            or threes > made or assists > made
            or str(pts) != game[side + "_score"]):
        raise ValueError(f"Inconsistent totals for {game['game_id']} {side}")
    return dict(pts=pts, ast=assists, reb=reb, blk=count("blocks"),
                stl=count("steals"), tov=tov)


def normalize(schedule, boxes, replacements=(), *, through=None):
    """Join a season by game ID and side, keeping finals through the cutoff date."""
    rows = defaultdict(list)
    for row in boxes:
        rows[row["game_id"]].append((row["team_home_away"], row))
    for row in replacements:
        rows[row["game_id"]].append((row["side"], row))

    games = []
    seen = set()
    for g in schedule:
        notes = g["notes_headline"]
        if (g["season_type"] != "2" or g["status_type_name"] == "STATUS_POSTPONED"
                or "All-Star" in notes or "NBA Cup Championship" in notes
                or "In-Season Tournament Championship" in notes):
            continue
        gid, date, season = g["game_id"], g["game_date"], int(g["season"]) - 1
        tip = datetime.fromisoformat(g["date"].replace("Z", "+00:00"))
        if (not tip.tzinfo or tip.astimezone(EASTERN).date().isoformat() != date
                or not f"{season}-10-01" <= date <= f"{season+1}-04-30"):
            raise ValueError(f"Invalid Eastern game date for {gid}")
        if not gid or gid in seen or g["neutral_site"] not in ("true", "false"):
            raise ValueError(f"Duplicate game or missing schedule information for {gid}")
        seen.add(gid)
        game = dict(date=date, season=season, home=team(g["home_abbreviation"]),
                    away=team(g["away_abbreviation"]), neutral=g["neutral_site"] == "true",
                    h=None, a=None)
        if date <= (through or CUTOFF):
            if g["status_type_name"] != "STATUS_FINAL" or g["status_type_completed"] != "true":
                raise ValueError(f"Missing final for {gid}")
            source_id, expected_date, totals = REPLACEMENTS.get(gid, (gid, date, None))
            pair = rows[source_id]
            if date != expected_date or sorted(side for side, _ in pair) != ["away", "home"]:
                raise ValueError(f"Expected one matched home and away box for {gid}")
            for side, row in pair:
                game[side[0]] = box(row, g, side, totals)
            if game["h"]["pts"] == game["a"]["pts"]:
                raise ValueError(f"Tied final for {gid}")
            if game["h"]["stl"] > game["a"]["tov"] or game["a"]["stl"] > game["h"]["tov"]:
                raise ValueError(f"Steals exceed opposing turnovers for {gid}")
        games.append(game)
    return sorted(games, key=lambda game: (game["date"], game["home"]))


def source(tag, filename, sources):
    path = PRIVATE / filename
    url = RELEASES + tag + "/" + filename
    if not path.exists():
        with urlopen(url, timeout=60) as response:
            data = response.read()
        if b"game_id" not in data.partition(b"\n")[0]:
            raise ValueError(f"Not a game CSV: {url}")
        path.write_bytes(data)
    sources[filename] = dict(url=url, sha256=hashlib.sha256(path.read_bytes()).hexdigest())
    with path.open(encoding="utf-8-sig", newline="") as stream:
        yield from csv.DictReader(stream)


def main():
    PRIVATE.mkdir(exist_ok=True)
    sources, games = {}, []
    for year in range(2022, 2028):
        schedule = source("espn_nba_schedules", f"nba_schedule_{year}.csv", sources)
        espn = source("espn_nba_team_boxscores", f"team_box_{year}.csv", sources)
        nba = (source("nba_stats_team_boxscores", f"team_boxscores_{year}.csv", sources)
               if year in (2023, 2025, 2026) else ())
        season = normalize(schedule, espn, nba)
        dates = [(g["date"], g[side]) for g in season for side in ("home", "away")]
        appearances = Counter(code for _, code in dates)
        if (any(g["season"] != year - 1 for g in season) or len(set(dates)) != len(dates)
                or any(appearances[code] != 82 for code in TEAMS)):
            raise ValueError(f"Expected 82 distinct game dates for every team in {year}")
        games.extend(season)
    data = json.dumps(games, separators=(",", ":")).encode()
    digest = hashlib.sha256(data).hexdigest()
    manifest = dict(through=CUTOFF, inputs=sources, games_sha256=digest)
    (PRIVATE / "games.json").write_bytes(data)
    (PRIVATE / "sources.json").write_text(json.dumps(manifest, indent=2) + "\n")
    print(f"{len(games)} games, {sum(g['h'] is not None for g in games)} finals "
          f"through {CUTOFF}, SHA-256 {digest}")


if __name__ == "__main__":
    main()
