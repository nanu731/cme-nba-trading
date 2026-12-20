"""Post-hoc sensitivity of frozen Paired forecast errors to benchmark and block choice."""
import csv
import gzip
import hashlib
import json
from collections import Counter, defaultdict
from datetime import date
from math import sqrt
from pathlib import Path
from statistics import mean, median

import numpy as np

from forecast import project


ROOT = Path(__file__).resolve().parents[1]
WINDOWS_HASH = "e2728182c2ded6e7be9e7ac0fba871f3cfc4cf680c75f3319cd60899a2d882e3"
GAMES_HASH = "6e43a73f840dff85b3f32f1b91ec66aad2d158c5daa7ca8811a7b9f361028b94"
BASELINES = ("Flat", "Drift", "Form", "Adjusted")


def league_drift(games, start):
    """Weighted points per team-game. Only steals and turnovers survive summing both sides."""
    origin = date.fromisoformat(start)
    points = exposure = 0.0
    for game in games:
        if game["date"] >= start:
            continue
        age = (origin - date.fromisoformat(game["date"])).days
        weight = 2 ** (-age / 150)
        home, away = game["h"], game["a"]
        points += weight * (8 * (home["stl"] + away["stl"]) - 5 * (home["tov"] + away["tov"]))
        exposure += 2 * weight
    if not exposure:
        raise ValueError(f"No games before {start}")
    return points / exposure


def summarize(blocks, baseline):
    """Drop whole forecast dates from scoring. All blocks contain the same 30 teams."""
    def rmse(model, omit=None):
        return sqrt(mean(scores[model] for start, scores in blocks.items() if start != omit))

    reference, paired = rmse(baseline), rmse("Paired")
    gains = {start: rmse(baseline, start) - rmse("Paired", start) for start in blocks}
    return dict(baseline=baseline, blocks=len(blocks), rmse=reference, pairedRmse=paired,
                wins=sum(scores["Paired"] < scores[baseline] for scores in blocks.values()),
                minGain=min(gains.values()), maxGain=max(gains.values()),
                reversals=[day for day, gain in gains.items() if gain * (reference - paired) < 0])


def influence(blocks, groups, split, days):
    """Keep all teams together and both models on identical calendar samples."""
    dates, teams = [], defaultdict(list)
    for start, scores in sorted(blocks.items()):
        other = [row for date, row in blocks.items() if date!=start]
        gain = sqrt(mean(s["Adjusted"] for s in other))-sqrt(mean(s["Paired"] for s in other))
        dates.append(dict(start=start, gainWithout=gain, difference=scores["Adjusted"]-scores["Paired"]))
        for row in groups[split,days,start]:
            actual = int(row["actual"])
            teams[row["team"]].append((float(row["Adjusted"])-actual)**2 -
                                      (float(row["Paired"])-actual)**2)
    gaps = np.array([r["difference"] for r in dates])
    # Circular pairs preserve adjacency within each two-block draw. Descriptive only.
    pairs = (gaps+np.roll(gaps,-1))/2
    resampled = np.random.default_rng(20261220).choice(pairs,(10000,len(gaps)//2)).mean(axis=1)
    return dict(dates=dates, medianMse=median(gaps), resampled=np.quantile(resampled,[.025,.975]).tolist(),
                teams=[dict(code=code,difference=mean(values)) for code,values in sorted(teams.items())])


def _frozen_inputs():
    """Verify both complete frozen inputs before scoring."""
    windows = (ROOT / "data/windows.csv").read_bytes()
    if hashlib.sha256(windows).hexdigest() != WINDOWS_HASH:
        raise ValueError("Expected the complete frozen windows.csv")
    raw = gzip.decompress((ROOT / "data/basketball.json.gz").read_bytes())
    if hashlib.sha256(raw).hexdigest() != GAMES_HASH:
        raise ValueError("Expected the complete frozen basketball.json.gz")
    games = json.loads(raw)

    groups = defaultdict(list)
    for row in csv.DictReader(windows.decode().splitlines()):
        groups[row["split"], int(row["days"]), row["start"]].append(row)

    for (split, days, start), rows in groups.items():
        if len(rows) != 30 or len({r["team"] for r in rows}) != 30:
            raise ValueError(f"Expected all 30 teams at {start}")
    return games, groups


def selection_study():
    """Post-hoc test of the largest absolute Paired–Adjusted gap at each test start."""
    games, groups = _frozen_inputs()
    picks = defaultdict(list)
    errors = defaultdict(list)
    for (split, days, start), rows in groups.items():
        if split != "test":
            continue
        for r in rows:
            errors[days].append([float(r[m]) - int(r["actual"]) for m in ("Paired", "Adjusted")])
        row = max(rows, key=lambda r: abs(float(r["Paired"]) - float(r["Adjusted"])))
        team = row["team"]
        paired, adjusted = float(row["Paired"]), float(row["Adjusted"])
        forecast = project(games, start, days)[team]
        if forecast["games"] != int(row["games"]) or abs(forecast["Paired"] - paired) > 1e-8:
            raise ValueError(f"Fixture replay differs from frozen forecast for {team} at {start}")
        # Set the most supportive forecast to zero. Keep the full realized outcome.
        supportive = max if paired > 0 else min
        stressed = paired - supportive(g["Paired"] for g in forecast["fixtures"])
        actual = int(row["actual"])
        picks[days].append(dict(team=team, agree=paired * adjusted > 0, miss=paired * actual < 0,
                                moreExtreme=abs(paired) > abs(adjusted), flip=paired * stressed < 0,
                                pairedError=abs(paired - actual), adjustedError=abs(adjusted - actual),
                                stressedError=abs(stressed - actual)))

    reports = []
    for days, rows in picks.items():
        reports.append(dict(
            days=days, picks=len(rows), teams=dict(Counter(r["team"] for r in rows).most_common()),
            allRows=len(errors[days]), errorCorrelation=float(np.corrcoef(errors[days], rowvar=False)[0, 1]),
            sameDirection=sum(r["agree"] for r in rows), signMisses=sum(r["miss"] for r in rows),
            pairedMoreExtreme=sum(r["moreExtreme"] for r in rows), flips=sum(r["flip"] for r in rows),
            pairedWins=sum(r["pairedError"] < r["adjustedError"] for r in rows),
            adjustedWins=sum(r["adjustedError"] < r["pairedError"] for r in rows),
            stressedWins=sum(r["stressedError"] < r["pairedError"] for r in rows),
            pairedMae=mean(r["pairedError"] for r in rows), adjustedMae=mean(r["adjustedError"] for r in rows),
            stressedMae=mean(r["stressedError"] for r in rows)))
    return reports


def compare():
    """Compare the complete frozen windows. No model is refitted."""
    games, groups = _frozen_inputs()
    scores = defaultdict(dict)
    for (split, days, start), rows in groups.items():
        drift = league_drift(games, start)
        for row in rows:
            row["Drift"] = drift * int(row["games"])
        # Team strength, venue and rest cancel across the two sides in Paired.
        if abs(sum(float(r["Paired"]) - r["Drift"] for r in rows)) > 1e-8:
            raise ValueError(f"League drift disagrees with the frozen Paired total at {start}")
        scores[split, days][start] = {
            model: mean((float(r[model]) - int(r["actual"])) ** 2 for r in rows)
            for model in (*BASELINES, "Paired")
        }
    reports = []
    for (split, days), blocks in scores.items():
        for baseline in BASELINES:
            row = dict(split=split, days=days, **summarize(blocks, baseline))
            if baseline=="Adjusted":
                row["influence"]=influence(blocks,groups,split,days)
            reports.append(row)
    return reports


if __name__ == "__main__":
    print("Post-hoc comparison. Gain = baseline RMSE minus Paired RMSE in points.")
    print("Split | Days | Baseline | RMSE | Paired RMSE | Paired block wins |"
          " Gain range omitting one block | Omitted starts reversing the winner")
    for r in compare():
        print(f"{r['split']} | {r['days']} | {r['baseline']} | {r['rmse']:.2f} | "
              f"{r['pairedRmse']:.2f} | {r['wins']}/{r['blocks']} | "
              f"{r['minGain']:+.2f} to {r['maxGain']:+.2f} | {', '.join(r['reversals']) or 'none'}")
