"""Historical diagnostics for the frozen Paired model, independent of trading."""
from collections import defaultdict
import csv
import gzip
import json
from datetime import date, timedelta
from math import sqrt
from pathlib import Path
from statistics import mean

import numpy as np

from forecast import contributions
from study import bounds, replay, rmse


def outcomes(games, season):
    """Attach the previous scheduled host as a travel proxy. No location inference."""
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
            scores[key] = sum(contributions(game[own], game[other]).values()), change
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
            score, travel = scores[g["date"], team]
            actual += score
            miss = g["Paired"] - score
            venue = {-1: "away", 0: "neutral", 1: "home"}[g["venue"]]
            rest = {-1: "less rest", 0: "equal rest flags", 1: "more rest"}[g["rest"]]
            for label in (travel, venue, rest):
                context[label].append(miss)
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
