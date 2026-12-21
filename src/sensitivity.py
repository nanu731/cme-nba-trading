"""Read-only checks against the Paired study frozen at 183ca18. See SENSITIVITY.md."""
import csv
import hashlib
import json
from math import sqrt
from pathlib import Path
from statistics import mean

import numpy as np

from forecast import contributions, project
from study import bounds, errors, replay, rmse


def pinned(path, digest):
    data = Path(path).read_bytes()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f"Expected the frozen {path} from 183ca18")
    return data


def correct(games, turnovers, venues):
    """Change only the specified fields in a freshly decoded copy of the games."""
    if turnovers:
        game, = (g for g in games if (g["date"], g["away"], g["home"]) ==
                 ("2024-03-02", "DEN", "LAL"))
        if game["h"]["tov"] != 15:
            raise ValueError("Unexpected Lakers turnover count")
        game["h"]["tov"] = 7
        if (sum(contributions(game["h"], game["a"]).values()),
                sum(contributions(game["a"], game["h"]).values())) != (-107, 102):
            raise ValueError("Corrected score disagrees with scorer's report")
    if venues:
        for pair in [("IND", "MIL"), ("NOP", "LAL")]:
            game, = (g for g in games if g["date"] == "2023-12-07"
                     and (g["away"], g["home"]) == pair)
            if game["neutral"]:
                raise ValueError("Expected a non-neutral flag in the frozen schedule")
            game["neutral"] = True


def compare(games, days, frozen, snapshot, baseline):
    report = snapshot["reports"][str(days)]
    if report["selected"] != "Paired":
        raise ValueError("This audit only checks Paired")
    validation = replay(games, 2024, days)
    test = replay(games, 2025, days)
    peaks = []
    for split, rows in [("validation", validation), ("test", test)]:
        expected = [r for r in frozen if r["split"] == split and int(r["days"]) == days]
        if len(rows) != len(expected):
            raise ValueError("Unexpected number of team windows")
        changes = []
        for row, old in zip(rows, expected):
            if any(str(row[k]) != old[k] for k in ("start", "team", "games", "actual")):
                raise ValueError("Window or outcome changed")
            changes.append(abs(row["Paired"] - float(old["Paired"])))
        peaks.append(max(changes))

    forecasts = project(games, snapshot["start"], days)
    peaks.append(max(abs(forecasts[t["code"]]["Paired"] - t[str(days)]["estimate"])
                     for t in snapshot["teams"]))
    # Keep Paired fixed. Recompute its interval limits only from validation residuals.
    quantiles = np.quantile([(r["actual"] - r["Paired"]) / sqrt(r["games"])
                             for r in validation if r["games"]], [0.1, 0.9])
    hits = 0
    for row in test:
        lo, hi = bounds(row["Paired"], row["games"], quantiles)
        hits += int(lo <= row["actual"] <= hi)
    residuals = errors(test, "Paired")
    metrics = dict(validation=rmse(validation, "Paired"), rmse=rmse(test, "Paired"),
                   mae=mean(map(abs, residuals)), bias=mean(residuals))
    published = next(m for m in report["models"] if m["name"] == "Paired")
    deltas = [value - published[key] for key, value in metrics.items()]
    if baseline and (max(peaks + list(map(abs, deltas))) > 1e-8
                     or hits != round(report["coverage"] * len(test))):
        raise ValueError("Failed to reproduce the frozen Paired run")
    print(days, "days |", *(f"{x:+.9f}" for x in deltas),
          "|", *(f"{x:.9f}" for x in peaks), "|", f"{hits}/{len(test)}")


def run():
    snapshot = json.loads(pinned("web/study.json",
        "9cda4f2874290634e6fba192c7fa7ad9b21a5b09f235c5e8654903c58b4c9aed"))
    windows = pinned("data/windows.csv",
        "e2728182c2ded6e7be9e7ac0fba871f3cfc4cf680c75f3319cd60899a2d882e3")
    frozen = list(csv.DictReader(windows.decode().splitlines()))
    raw = pinned("private/games.json", snapshot["gamesHash"])
    print("Horizon | Δ validation RMSE, test RMSE, MAE, bias |"
          " peak absolute forecast changes (validation, test, snapshot) | test hits")
    for name, turnovers, venues in [("Frozen", False, False), ("Turnovers", True, False),
                                    ("Venues", False, True), ("Both", True, True)]:
        print(name)
        games = json.loads(raw)
        correct(games, turnovers, venues)
        for days in (7, 28):
            compare(games, days, frozen, snapshot, not turnovers and not venues)


if __name__ == "__main__":
    run()


def portfolio_tail(days):
    """Compare equal-weight forecast misses with and without common calendar shocks."""
    blocks = {}
    with (Path(__file__).resolve().parents[1] / "data/windows.csv").open() as source:
        for row in csv.DictReader(source):
            if row["split"] != "test" or int(row["days"]) != days:
                continue
            block = blocks.setdefault(row["start"], {})
            if row["team"] in block:
                raise ValueError("Duplicate team")
            block[row["team"]] = float(row["Paired"]) - float(row["actual"])
    teams = sorted(next(iter(blocks.values())))
    if len(teams) != 30 or any(sorted(b) != teams for b in blocks.values()):
        raise ValueError("Incomplete calendar block")
    misses = np.array([[b[t] for t in teams] for b in blocks.values()])
    rng = np.random.default_rng(20261221)
    independent = misses[rng.integers(len(blocks), size=(10000, 30)), np.arange(30)]
    return len(blocks), *(round(float(np.quantile(x.mean(axis=1), .95)), 2)
                          for x in (misses, independent))
