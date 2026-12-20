"""Generate a frozen, market-data-free basketball study for the static desk."""
import csv
import hashlib
import json
from collections import Counter, defaultdict
from datetime import date, timedelta
from math import sqrt
from pathlib import Path
from statistics import mean, stdev

import numpy as np

from forecast import MODELS, contributions, project


def replay(games, season, days):
    """One origin per complete block, all teams together. No order simulations."""
    dates = [g["date"] for g in games if g["season"] == season]
    start = date.fromisoformat(min(dates))
    last = date.fromisoformat(max(dates))
    block = timedelta(days=days)
    rows = []
    while start + block <= last + timedelta(days=1):
        day, end = start.isoformat(), (start + block).isoformat()
        forecasts = project(games, day, days)
        actual = Counter()
        for g in games:
            if day <= g["date"] < end:
                actual[g["home"]] += sum(contributions(g["h"], g["a"]).values())
                actual[g["away"]] += sum(contributions(g["a"], g["h"]).values())
        for team, forecast in forecasts.items():
            rows.append(dict(start=day, team=team, actual=actual[team], **forecast))
        start += block
    return rows


def bounds(estimate, count, quantiles):
    lo, hi = quantiles
    return estimate + lo * sqrt(count), estimate + hi * sqrt(count)


def errors(rows, name):
    return [r[name] - r["actual"] for r in rows]


def rmse(rows, name):
    return sqrt(mean(e * e for e in errors(rows, name)))


def evaluate(validation, test):
    scores = {name: rmse(validation, name) for name in MODELS}
    selected = min(scores, key=scores.get)
    residuals = [(r["actual"] - r[selected]) / sqrt(r["games"])
                 for r in validation if r["games"]]
    quantiles = tuple(map(float, np.quantile(residuals, [0.1, 0.9])))

    hits = defaultdict(list)
    origins = defaultdict(list)
    for r in test:
        lower, upper = bounds(r[selected], r["games"], quantiles)
        hits[r["games"]].append(lower <= r["actual"] <= upper)
        origins[r["start"]].append(r)
    report = {
        "selected": selected, "n": len(test), "validationN": len(validation),
        "blocks": len(origins),
        "coverage": mean(hit for group in hits.values() for hit in group),
        "activeCoverage": mean(hit for n, group in hits.items() if n for hit in group),
        "byCount": [{"games": n, "n": len(group), "coverage": mean(group)}
                    for n, group in sorted(hits.items())],
        "models": [
            dict(name=name, validation=scores[name], rmse=rmse(test, name),
                 mae=mean(map(abs, errors(test, name))), bias=mean(errors(test, name)))
            for name in MODELS
        ],
        "byStart": [{"start": day, "selected": rmse(rows, selected),
                     "flat": rmse(rows, "Flat")} for day, rows in origins.items()],
    }
    return report, quantiles


def profiles(games, season):
    """Decompose season-to-date performance. No published index or price levels."""
    paths, totals = defaultdict(list), defaultdict(Counter)
    for g in sorted(games, key=lambda row: row["date"]):
        if g["season"] != season or g["h"] is None:
            continue
        for role, other in [("home", "away"), ("away", "home")]:
            team = g[role]
            parts = contributions(g[role[0]], g[other[0]])
            totals[team].update(parts)
            paths[team].append(dict(date=g["date"], opp=g[other], move=sum(parts.values())))
    return {
        team: {"code": team, "path": path, "drivers": dict(totals[team]),
               "total": sum(totals[team].values()),
               "sd": stdev(r["move"] for r in path) if len(path) > 1 else None}
        for team, path in sorted(paths.items())
    }


def run():
    manifest = json.loads(Path("private/sources.json").read_text())
    raw = Path("private/games.json").read_bytes()
    if hashlib.sha256(raw).hexdigest() != manifest["games_sha256"]:
        raise ValueError("Games and ingestion manifest disagree")
    games = json.loads(raw)
    cutoff = manifest["through"]
    start = (date.fromisoformat(cutoff) + timedelta(days=1)).isoformat()
    teams = profiles(games, 2026)
    if len(teams) != 30 or any((g["date"] <= cutoff) != (g["h"] is not None) for g in games):
        raise ValueError("Incomplete study inputs")
    reports, evidence = {}, []
    for days in (7, 28):
        validation = replay(games, 2024, days)
        test = replay(games, 2025, days)
        report, quantiles = evaluate(validation, test)
        reports[days] = report
        model = report["selected"]
        future = project(games, start, days)
        for split, rows in (("validation", validation), ("test", test)):
            for row in rows:
                record = {k: v for k, v in row.items() if k != "fixtures"}
                evidence.append(dict(split=split, days=days, **record))
        for team, profile in teams.items():
            pred = future[team]
            estimate = pred[model]
            lower, upper = bounds(estimate, pred["games"], quantiles)
            test_errors = errors([r for r in test if r["team"] == team], model)
            fixtures = [dict(date=g["date"], opp=g["opp"], venue=g["venue"],
                             rest=g["rest"], change=g[model]) for g in pred["fixtures"]]
            profile[days] = dict(estimate=estimate, low=lower, high=upper,
                                 mae=mean(map(abs, test_errors)), fixtures=fixtures,
                                 models={name: pred[name] for name in MODELS})
        print(days, model, report["models"], "coverage", report["coverage"])

    snapshot = dict(through=cutoff, start=start, reports=reports, teams=list(teams.values()),
                    historicalGames=sum(g["season"] < 2026 for g in games),
                    seasonGames=sum(len(t["path"]) for t in teams.values()) // 2,
                    gamesHash=manifest["games_sha256"])
    with Path("data/windows.csv").open("w", newline="") as output:
        writer = csv.DictWriter(output, fieldnames=evidence[0].keys(), lineterminator="\n")
        writer.writeheader()
        writer.writerows(evidence)
    Path("web/study.json").write_text(json.dumps(snapshot, allow_nan=False, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    run()
