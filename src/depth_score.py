"""Score Depth against the frozen team and player studies, with common calendar checks."""
from collections import defaultdict
from datetime import date, timedelta
from itertools import combinations
from math import fsum, isfinite, sqrt

from compare_windows import _frozen_inputs, league_drift
from forecast import MODELS
from rotation import VARIANTS
from rotation_study import archived

DEPTH = ("Depth", "NoMoves", "NoHealth", "Roster")
ALL = (*MODELS, "Drift", *VARIANTS, "Team", "Selected", "Half", *DEPTH, "Blend")
MINUTES = ("missOld", "missNew", "overOld", "overNew")
REFS = ("Rotation", "Paired")


def _checked(rows):
    """Join by the full frozen key and restore date order before scoring."""
    players = archived()
    if len(rows) != len(players):
        raise ValueError("Expected one Depth forecast per archived player window")
    supplied = {}
    for raw in rows:
        key = tuple(str(raw.get(k)) for k in ("split", "days", "start", "team"))
        if key in supplied:
            raise ValueError(f"Duplicate Depth forecast at {key}")
        try:
            r = {m: float(raw[m]) for m in (*DEPTH, *MINUTES)}
            games = int(str(raw["games"]))
            trades = int(str(raw["tradeGames"]))
            actual = int(str(raw["actual"]))
        except (KeyError, TypeError, ValueError) as exc:
            raise ValueError(f"Invalid Depth row at {key}") from exc
        if not all(isfinite(v) for v in r.values()) or trades not in (0, games):
            raise ValueError(f"Invalid forecasts or trade exposure at {key}")
        for suffix in ("Old", "New"):
            miss, over = r["miss" + suffix], r["over" + suffix]
            if not (0 <= miss <= 240 * games + 1e-6 and 0 <= over <= miss + 1e-6):
                raise ValueError(f"Impossible player minute totals at {key}")
        supplied[key] = dict(r, actual=actual, games=games, tradeGames=trades)

    history, groups = _frozen_inputs()
    drift = {}
    controls = {}
    for (split, days, start), block in groups.items():
        if start not in drift:
            drift[start] = league_drift(history, start)
        for row in block:
            controls[split, str(days), start, row["team"]] = row

    checked = defaultdict(list)
    for p in players:
        split, days, start, team = p["split"], p["days"], p["start"], p["team"]
        key = split, str(days), start, team
        r, c = supplied.get(key), controls[key]
        if r is None or any(r[k] != p[k] or r[k] != int(c[k]) for k in ("actual", "games")):
            raise ValueError(f"Missing or mismatched frozen window at {key}")
        r.update(start=start, team=team, Drift=drift[start] * r["games"])
        r.update({m: float(c[m]) for m in MODELS})
        r.update({m: p[m] for m in VARIANTS})
        # Both horizons selected these pure weights in the original Rotation study.
        r.update(Team=r["Paired"], Selected=r["Rotation"], Half=(r["Paired"] + r["Rotation"]) / 2)
        checked[split, days].append(r)
    return checked


def _rmse(rows, model):
    return sqrt(fsum((r[model] - r["actual"]) ** 2 for r in rows) / len(rows))


def _models(rows):
    result = {}
    for m in ALL:
        errors = [r[m] - r["actual"] for r in rows]
        result[m] = dict(rmse=_rmse(rows, m), mae=fsum(map(abs, errors)) / len(rows),
                         bias=fsum(errors) / len(rows))
    return result


def _minutes(rows):
    games = sum(r["games"] for r in rows)
    return dict(games=games, **{k: fsum(r[k] for r in rows) / games if games else None for k in MINUTES})


def _slice(rows):
    return dict(n=len(rows), minutes=_minutes(rows), models=_models(rows) if rows else {})


def _ranking(starts):
    """Order all team pairs within each start. Ignore tied results, split predicted ties."""
    pairs = [(a,b) for block in starts.values() for a,b in combinations(block,2)
             if a["actual"] != b["actual"]]
    return {m: fsum(.5 if a[m] == b[m] else
                    (a[m] > b[m]) == (a["actual"] > b["actual"]) for a,b in pairs) / len(pairs)
            for m in ("Paired","Rotation","Depth","Blend")}


def qualifies(report):
    """Screen the standalone model on unrounded test metrics, separately by horizon."""
    models = report["models"]
    return (report["minutes"]["missNew"] < report["minutes"]["missOld"]
            and all(models["Depth"]["rmse"] <= .99 * models[m]["rmse"]
                    and all(p["Depth"] < p[m] for p in report["phases"] + report["omitted"])
                    for m in REFS))


def _horizon(validation, test):
    # The ascending grid breaks exact ties in favor of keeping more Rotation.
    def blend(r, w):
        return (1 - w) * r["Rotation"] + w * r["Depth"]

    weight = min((0, .25, .5, .75, 1),
                 key=lambda w: fsum((blend(r, w) - r["actual"]) ** 2 for r in validation))
    for r in validation + test:
        r["Blend"] = blend(r, weight)
    models = _models(test)
    for m in ALL:
        models[m]["validation"] = _rmse(validation, m)

    starts, teams = defaultdict(list), defaultdict(list)
    for r in test:
        starts[r["start"]].append(r)
        teams[r["team"]].append(r)

    def compare(rows):
        return {m: _rmse(rows, m) for m in ("Depth", *REFS, "Blend")}

    def calendar(days, omit=False):
        # Each frozen season spans 168 days at both horizons. Keep all opponents together.
        origin = date.fromisoformat(min(starts))
        results = []
        for offset in range(0, 168, days):
            start = (origin + timedelta(days=offset)).isoformat()
            end = (origin + timedelta(days=offset + days - 1)).isoformat()
            rows = [r for r in test if (start <= r["start"] <= end) != omit]
            results.append(dict(start=start, end=end, n=len(rows), minutes=_minutes(rows), **compare(rows)))
        return results

    by_team = {code: compare(rows) for code, rows in teams.items()}
    report = dict(n=len(test), validationN=len(validation), depthWeight=weight, models=models,
                  blocks=len(starts), wins=sum(_rmse(v, "Depth") < _rmse(v, "Rotation") for v in starts.values()),
                  teams=by_team, teamWins=sum(v["Depth"] < v["Rotation"] for v in by_team.values()),
                  phases=calendar(56), periods=calendar(28), omitted=calendar(28, omit=True),
                  minutes=_minutes(test), validationMinutes=_minutes(validation), pairAccuracy=_ranking(starts),
                  trade=_slice([r for r in test if r["tradeGames"]]),
                  noTrade=_slice([r for r in test if not r["tradeGames"]]))
    report["qualifies"] = qualifies(report)
    return report


def score(rows):
    """Read all 1,800 CSV records and score each horizon on its own matched windows."""
    groups = _checked(rows)
    return {str(n): _horizon(groups["validation", n], groups["test", n]) for n in (7, 28)}
