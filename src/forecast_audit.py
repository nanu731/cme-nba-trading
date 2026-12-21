"""Reproduce the risk diagnostics. No futures prices, executions or P&L."""
from collections import Counter
from datetime import date, timedelta
import json
from math import ceil, fsum, sqrt
from statistics import correlation, pstdev

from blend_study import INPUT_SHA, INPUTS, ROOT, archive, checked, matched
from compare_windows import _frozen_inputs
from matchup_study import comparison, forecast_pairs
from optimized_study import fit
from rotation import target


def audit(rows, excluded):
    weights = fit(rows)
    model = max(weights, key=weights.get) + "Splice"
    if max(weights.values()) != 1:
        raise ValueError("Reassess the audit when the optimizer selects a mixture")

    def error(r, name):
        return r["forecasts"][name] - r["actual"]

    def rmse(sample, name):
        return sqrt(fsum(error(r, name)**2 for r in sample) / len(sample))

    def savings(sample):
        return fsum(error(r, "EqualSplice")**2 - error(r, model)**2 for r in sample)

    def tail(name):
        values = sorted(abs(error(r, name)) for r in rows)
        return dict(p95=values[ceil(.95*len(values))-1], worst=values[-1])

    teams = {code: [r for r in rows if r["team"] == code] for code in sorted({r["team"] for r in rows})}
    leaders = sorted(teams, key=lambda code: savings(teams[code]), reverse=True)
    # Concentration diagnostic only. These teams are selected after observing the errors.
    chosen = leaders[:1 if rows[0]["days"] == "7" else 3]
    rest = [r for r in rows if r["team"] not in chosen]
    comparisons = {}
    for name in ("EqualSplice", "Paired"):
        # Does moving away from the benchmark point toward the realized outcome?
        products = [(error(r, model)-error(r, name)) * -error(r, name) for r in rows]
        comparisons[name] = dict(
            closer=sum(abs(error(r, model)) < abs(error(r, name)) for r in rows),
            toward=sum(v > 0 for v in products), neutral=sum(v == 0 for v in products),
            teams_better=sum(rmse(group, model) < rmse(group, name) for group in teams.values()),
            rmse=rmse(rows, name), **tail(name))
    return dict(model=model, rows=len(rows), teams=len(teams), compared=comparisons,
                selected=dict(rmse=rmse(rows, model), **tail(model)),
                excluded_paired_rmse=sqrt(fsum((float(r["Paired"])-int(r["actual"]))**2
                                               for r in excluded)/len(excluded)),
                concentrated=chosen, share=1-savings(rest)/savings(rows),
                rest_rmse=[rmse(rest, name) for name in (model, "EqualSplice")],
                player_correlation=correlation(*[[r["forecasts"][p+"Splice"] for r in rows]
                                                for p in ("NoMoves", "Depth")]))


def run():
    raw = archive()
    rows = matched(raw, checked(INPUTS.read_bytes(), INPUT_SHA))
    forecast_pairs(rows)
    results = {days: audit([r for r in rows if r["days"] == days],
                           [r for r in raw if r["days"] == days and not r["Market"]])
               for days in ("7", "28")}
    # In the realized schedule these teams advance to Dec 8. Count rows issued
    # before their own quarterfinal ended but already including that game.
    qualifiers = dict(ATL="2026-12-04", SAS="2026-12-04", BOS="2026-12-05", MEM="2026-12-05")
    results["future_opponents"] = Counter(
        r["days"] for r in rows if r["start"] <= qualifiers.get(r["team"], "")
        and date.fromisoformat(r["start"]) + timedelta(days=int(r["days"])) > date(2026, 12, 8))
    after = [r for r in rows if r["days"] == "7" and r["start"] >= "2026-12-06"]
    eligible = sum(r["days"] == "7" and r["start"] >= "2026-12-06" for r in raw)//2
    scores = comparison(after, eligible)
    results["after_quarterfinals"] = dict(games=scores["games"], eligible=eligible,
        rmse={k: scores["models"][k]["rmse"] for k in ("RotationSplice", "NoMovesSplice", "EqualSplice")})
    games, _ = _frozen_inputs()
    pairs = [target(g) for g in games if g["season"] == 2025]
    home, away = zip(*pairs)
    results["opponents"] = dict(games=len(pairs), correlation=correlation(home, away),
                                home_sd=pstdev(home), away_sd=pstdev(away),
                                difference_sd=pstdev(h-a for h,a in pairs))
    checks = json.loads((ROOT / "web/checks.json").read_text())
    results["frozen_checks"] = Counter(r["status"] for d in checks["days"] for r in d["rows"])
    return results


if __name__ == "__main__":
    print(json.dumps(run(), indent=2))
