"""Historical diagnostics for the frozen Paired model, independent of trading."""
from collections import defaultdict
import csv
import gzip
import json
from datetime import date, datetime, timedelta, timezone
from math import asin, cos, radians, sin, sqrt
from zoneinfo import ZoneInfo
from pathlib import Path
from statistics import mean

import numpy as np

from forecast import contributions
from study import bounds, replay, rmse


# OurAirports public-domain representative host airports.
AIRPORTS = {
    "ATL": (33.6367, -84.4281, "New_York"),  # ATL
    "BOS": (42.3620, -71.0079, "New_York"),  # BOS
    "BKN": (40.6394, -73.7793, "New_York"),  # JFK
    "CHA": (35.2140, -80.9431, "New_York"),  # CLT
    "CLE": (41.4117, -81.8498, "New_York"),  # CLE
    "MIA": (25.7960, -80.2898, "New_York"),  # MIA
    "NYK": (40.6394, -73.7793, "New_York"),  # JFK
    "ORL": (28.4294, -81.3090, "New_York"),  # MCO
    "PHI": (39.8719, -75.2411, "New_York"),  # PHL
    "WAS": (38.8521, -77.0377, "New_York"),  # DCA
    "CHI": (41.9786, -87.9048, "Chicago"),  # ORD
    "DAL": (32.8968, -97.0380, "Chicago"),  # DFW
    "HOU": (29.9844, -95.3414, "Chicago"),  # IAH
    "MEM": (35.0438, -89.9763, "Chicago"),  # MEM
    "MIL": (42.9472, -87.8966, "Chicago"),  # MKE
    "MIN": (44.8801, -93.2217, "Chicago"),  # MSP
    "NOP": (29.9934, -90.2647, "Chicago"),  # MSY
    "OKC": (35.3934, -97.5982, "Chicago"),  # OKC
    "SAS": (29.5337, -98.4698, "Chicago"),  # SAT
    "DEN": (39.8600, -104.6738, "Denver"),  # DEN
    "UTA": (40.7889, -111.9799, "Denver"),  # SLC
    "GSW": (37.6198, -122.3748, "Los_Angeles"),  # SFO
    "LAC": (33.9425, -118.4080, "Los_Angeles"),  # LAX
    "LAL": (33.9425, -118.4080, "Los_Angeles"),  # LAX
    "POR": (45.5887, -122.5980, "Los_Angeles"),  # PDX
    "SAC": (38.6954, -121.5910, "Los_Angeles"),  # SMF
    "PHX": (33.4353, -112.0059, "Phoenix"),  # PHX
    "TOR": (43.6759, -79.6294, "Toronto"),  # YYZ
    "DET": (42.2138, -83.3538, "Detroit"),  # DTW
    "IND": (39.7173, -86.2944, "Indiana/Indianapolis"),  # IND
}


def route(origin, destination, day):
    """Airport great-circle km and signed clock difference on game day."""
    lat, lon, zone = AIRPORTS[origin]
    end_lat, end_lon, end_zone = AIRPORTS[destination]
    a = (sin(radians(end_lat - lat) / 2)**2 +
         cos(radians(lat)) * cos(radians(end_lat)) * sin(radians(end_lon - lon) / 2)**2)
    instant = datetime.fromisoformat(day).replace(hour=18, tzinfo=timezone.utc)
    offsets = [instant.astimezone(ZoneInfo("America/" + z)).utcoffset() for z in (zone, end_zone)]
    return 12742 * asin(sqrt(a)), (offsets[1] - offsets[0]).total_seconds() / 3600


def outcomes(games, season):
    """Attach the previous scheduled host as a travel proxy. Neutral games break the chain."""
    hosts, scores = {}, {}
    for game in sorted(games, key=lambda g: g["date"]):
        if game["season"] != season:
            continue
        host = None if game["neutral"] else game["home"]
        for team, own, other in [(game["home"], "h", "a"), (game["away"], "a", "h")]:
            previous = hosts.get(team)
            change = "unknown" if not (previous and host) else (
                "changed host" if previous != host else "same host")
            key = (game["date"], team)
            if key in scores:
                raise ValueError("Ambiguous team date")
            scores[key] = sum(contributions(game[own], game[other]).values()), change, previous, host
            hosts[team] = host
    return scores


def audit(validation, test, scores, days):
    last_end = date.fromisoformat(max(r["start"] for r in validation)) + timedelta(days=days)
    if last_end.isoformat() > min(r["start"] for r in test):
        raise ValueError("Calibration must precede evaluation")
    residuals = [(r["actual"] - r["Paired"]) / sqrt(r["games"])
                 for r in validation if r["games"]]
    limits = np.quantile(residuals, [.1, .9])
    teams, context, pairs = defaultdict(list), defaultdict(list), defaultdict(list)
    for row in test:
        team = row["team"]
        low, high = bounds(row["Paired"], row["games"], limits)
        teams[team].append((abs(row["Paired"] - row["actual"]),
                            int(low <= row["actual"] <= high)))
        actual = 0
        for g in row["fixtures"]:
            score, travel, previous, host = scores[g["date"], team]
            actual += score
            miss = g["Paired"] - score
            venue = {-1: "away", 0: "neutral", 1: "home"}[g["venue"]]
            rest = {-1: "less rest", 0: "equal rest flags", 1: "more rest"}[g["rest"]]
            for label in (travel, venue, rest):
                context[label].append(miss)
            if previous and host:
                km, shift = route(previous, host, g["date"])
                distance = "same airport" if km == 0 else "under 1500 km" if km < 1500 else "1500+ km"
                context[distance].append(miss)
                if km:
                    clock = "east" if shift > 0 else "west" if shift < 0 else "same offset"
                    context[clock].append(miss)
            if venue == "home":
                pairs["-".join(sorted((team, g["opp"])))].append(abs(miss))
        if actual != row["actual"]:
            raise ValueError("Fixture scores disagree with team total")

    def team_stats(rows):
        errors, hits = zip(*rows)
        return dict(windows=len(rows), mae=mean(errors), coverage=mean(hits))

    return dict(
        paired=rmse(test, "Paired"),
        halfAdjusted=rmse([dict(r, blend=(r["Paired"] + r["Adjusted"]) / 2)
                           for r in test], "blend"),
        calibration=list(limits),
        teams={t: team_stats(group) for t, group in teams.items()},
        context={label: dict(n=len(values), bias=mean(values), mae=mean(map(abs, values)))
                 for label, values in context.items()},
        worstRepeatedPairs=sorted(
            [dict(pair=k, games=len(v), homeMAE=mean(v)) for k, v in pairs.items() if len(v) >= 3],
            key=lambda row: -row["homeMAE"])[:5],
    )


def player_check(folder, days):
    """Shrink injury effects and average two minutes projections at issue time."""
    def rows(name):
        with (folder / name).open() as source:
            return [r for r in csv.DictReader(source)
                    if r["split"] == "test" and int(r["days"]) == days]

    errors = defaultdict(list)
    seen = set()
    for r, d in zip(rows("rotation_windows.csv"), rows("depth_windows.csv"), strict=True):
        key = (r["start"], r["team"])
        if key in seen or any(r[k] != d[k] for k in ("start", "team", "games", "actual")):
            raise ValueError("Player windows are not uniquely matched")
        seen.add(key)
        rotation, depth = float(r["Rotation"]), float(d["Depth"])
        reduced = (rotation + float(r["NoReports"]) + depth + float(d["NoHealth"])) / 4
        for name, value in (("Rotation", rotation), ("Depth", depth),
                            ("average", (rotation + depth) / 2), ("halfHealth", reduced)):
            errors[name].append((value - float(r["actual"])) ** 2)
    if not seen:
        raise ValueError("No player windows")
    return dict(n=len(seen), rmse={k: sqrt(mean(v)) for k, v in errors.items()})


if __name__ == "__main__":
    archive = Path(__file__).resolve().parents[1] / "data/basketball.json.gz"
    games = json.loads(gzip.decompress(archive.read_bytes()))
    scores = outcomes(games, 2025)
    print(json.dumps({days: dict(audit(replay(games, 2024, days), replay(games, 2025, days), scores, days),
                                 players=player_check(archive.parent, days))
                      for days in (7, 28)}, indent=2, allow_nan=False))
