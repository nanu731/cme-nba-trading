"""Replay Paired errors for the first k fixtures. No prices or player refit required."""
import json
from collections import defaultdict
from datetime import date, timedelta
from math import sqrt
from statistics import mean

import numpy as np

from compare_windows import ROOT, _frozen_inputs
from forecast import contributions, project
from rotation_study import archived


def prefixes(team, fixtures, outcomes):
    error = 0
    for count, fixture in enumerate(fixtures, 1):
        error += outcomes[fixture["date"], team] - fixture["Paired"]
        yield count, error


def sample(games, groups, split):
    weeks = sorted(day for s, d, day in groups if s == split and d == 7)
    if len(weeks) != 24 or any(date.fromisoformat(w) != date.fromisoformat(weeks[0]) +
                               timedelta(weeks=i) for i, w in enumerate(weeks)):
        raise ValueError("Expected 24 consecutive weekly origins")
    end = (date.fromisoformat(weeks[-1]) + timedelta(days=7)).isoformat()
    outcomes = {}
    for g in games:
        if weeks[0] <= g["date"] < end:
            for side, a, b in (("home", "h", "a"), ("away", "a", "h")):
                outcomes[g["date"], g[side]] = sum(contributions(g[a], g[b]).values())
    counts = defaultdict(list)
    for start in weeks[:-3]:
        forecast = project(games, start, 28)
        for team, row in forecast.items():
            for n, error in prefixes(team, row["fixtures"], outcomes):
                counts[n].append((start, error))
        # Confirm every fourth origin also reproduces the original full horizon.
        for row in groups.get((split, 28, start), []):
            p = forecast[row["team"]]
            if p["games"] != int(row["games"]) or abs(p["Paired"] - float(row["Paired"])) > 1e-6:
                raise ValueError("Prefix forecasts differ from the study")
    return counts


def calibrate(counts):
    table = {}
    for n, data in counts.items():
        starts = len({start for start, _ in data})
        if len(data) >= 100 and starts >= 10:
            lo, hi = np.quantile([e for _, e in data], [.1, .9])
            table[n] = dict(n=len(data), starts=starts, low=round(float(lo), 6), high=round(float(hi), 6))
    return table


def render(table, by_count):
    # Publish later results as labels only. The endpoints stay frozen.
    data = {n: dict(band, tested=by_count[n]["n"],
                    inside=round(by_count[n]["n"] * by_count[n]["coverage"]))
            for n, band in table.items()}
    rows = json.dumps(data, allow_nan=False, indent=2, sort_keys=True)
    return "// 2024–25 Paired errors and 2025–26 checks from game_ranges.py.\nexport const ranges = " + rows + "\n"


def score(triples):
    if not triples:
        return None
    width = mean(hi - lo for _, lo, hi in triples)
    outside = [max(lo - error, error - hi, 0) for error, lo, hi in triples]
    return dict(n=len(triples), coverage=outside.count(0) / len(triples), width=width,
                loss=width + 10 * mean(outside))


def evaluate(table, groups):
    """Original active windows. Compare methods on the same supported rows."""
    rotation = {(r["start"], r["days"], r["team"]): r for r in archived()}
    report = {}
    for days in (7, 28):
        data = defaultdict(list)
        for (split, d, start), block in groups.items():
            if days != d:
                continue
            for row in block:
                player = rotation[start, d, row["team"]]
                n, actual = int(row["games"]), int(row["actual"])
                if (player["games"], player["actual"], player["split"]) != (n, actual, split):
                    raise ValueError("Rotation and Paired targets must agree")
                if n:
                    data[split].append((n, actual - float(row["Paired"]), actual - player["Rotation"]))
        test = [r for r in data["test"] if r[0] in table]
        result = {"unsupported": len(data["test"]) - len(test)}
        for index, model in enumerate(("Paired", "Rotation"), 1):
            lo, hi = np.quantile([r[index] / sqrt(r[0]) for r in data["validation"]], [.1, .9])
            result[model] = score([(r[index], float(lo) * sqrt(r[0]), float(hi) * sqrt(r[0]))
                                   for r in test])
        result["matched"] = score([(e, table[n]["low"], table[n]["high"]) for n, e, _ in test])
        report[days] = result
    return report


def replay():
    games, groups = _frozen_inputs()
    table = calibrate(sample(games, groups, "validation"))
    tested = sample(games, groups, "test")
    by_count = {}
    for n, data in sorted(tested.items()):
        if n in table:
            by_count[n] = score([(e, table[n]["low"], table[n]["high"]) for _, e in data])
        else:
            by_count[n] = dict(unsupported=len(data))
    return render(table, by_count), dict(counts=by_count, windows=evaluate(table, groups))


if __name__ == "__main__":
    module, report = replay()
    if module != (ROOT / "web/ranges.mjs").read_text():
        raise ValueError("Scanner scenarios differ from replay")
    print(json.dumps(report, indent=2, allow_nan=False))
