"""Post-hoc sensitivity of frozen Paired forecast errors to benchmark and block choice."""
import csv
import gzip
import hashlib
import json
from collections import defaultdict
from datetime import date
from math import sqrt
from pathlib import Path
from statistics import mean


ROOT = Path(__file__).resolve().parent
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


def compare():
    """Verify both complete frozen inputs before scoring. No model is refitted."""
    windows = (ROOT / "windows.csv").read_bytes()
    if hashlib.sha256(windows).hexdigest() != WINDOWS_HASH:
        raise ValueError("Expected the complete frozen windows.csv")
    raw = gzip.decompress((ROOT / "basketball.json.gz").read_bytes())
    if hashlib.sha256(raw).hexdigest() != GAMES_HASH:
        raise ValueError("Expected the complete frozen basketball.json.gz")
    games = json.loads(raw)

    groups = defaultdict(list)
    for row in csv.DictReader(windows.decode().splitlines()):
        groups[row["split"], int(row["days"]), row["start"]].append(row)

    scores = defaultdict(dict)
    for (split, days, start), rows in groups.items():
        if len(rows) != 30 or len({r["team"] for r in rows}) != 30:
            raise ValueError(f"Expected all 30 teams at {start}")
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
    return [dict(split=split, days=days, **summarize(blocks, baseline))
            for (split, days), blocks in scores.items() for baseline in BASELINES]


if __name__ == "__main__":
    print("Post-hoc comparison. Gain = baseline RMSE minus Paired RMSE in points.")
    print("Split | Days | Baseline | RMSE | Paired RMSE | Paired block wins |"
          " Gain range omitting one block | Omitted starts reversing the winner")
    for r in compare():
        print(f"{r['split']} | {r['days']} | {r['baseline']} | {r['rmse']:.2f} | "
              f"{r['pairedRmse']:.2f} | {r['wins']}/{r['blocks']} | "
              f"{r['minGain']:+.2f} to {r['maxGain']:+.2f} | {', '.join(r['reversals']) or 'none'}")
