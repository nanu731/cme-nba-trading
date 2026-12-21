"""Reproduce the risk diagnostics. No futures prices, executions or P&L."""
from collections import Counter
import csv
from datetime import date, timedelta
import json
from math import ceil, fsum, isfinite, sqrt
from operator import itemgetter
from statistics import correlation, pstdev

from blend_study import INPUT_SHA, INPUTS, PLAYERS, ROOT, archive, checked, matched
from matchup_study import PRIOR_LEADERS, comparison, forecast_pairs, opening

MODELS = ("RotationSplice", "DepthSplice", "NoMovesSplice", "EqualSplice", "Paired")
FIRST = date(2026, 11, 8)
CUTOFF = date(2026, 12, 20)  # exclusive, including the last available result on Dec 19
TUESDAY_SHA = "a09ac6f9cddda1f6c04df387ea1d29bf8ba0eb9b689feb2cb948ad34010bdb98"


def calendar_starts(days, *, rolling=False, first=FIRST):
    """Advance on the calendar even if a whole issue or slate is missing."""
    horizon = int(days)
    return [(first + timedelta(days=i)).isoformat()
            for i in range(0, (CUTOFF - first).days - horizon + 1, 1 if rolling else horizon)]


def scores(rows, models=MODELS):
    if not rows:
        return None
    result = {}
    for name in models:
        errors = sorted(abs(r["forecasts"][name] - r["actual"]) for r in rows)
        n = len(errors)
        result[name] = dict(rmse=sqrt(fsum(x*x for x in errors)/n), mae=fsum(errors)/n,
                            p95=errors[ceil(.95*n)-1], worst=errors[-1])
    return result


def tuesday_rows(eligible, sample, cuts):
    """Compare full-window and shortened forecasts against the same pre-Tuesday total."""
    key = itemgetter("game_id", "days", "team")
    indexed = {key(r): r for r in cuts}
    if len(indexed) != len(cuts) or len(cuts) != len(eligible):
        raise ValueError("Expected one Tuesday total per team opener")
    paired = {key(r): r for r in sample}
    rows = []
    for r in eligible:
        cut = indexed.pop(key(r), None)
        end = date.fromisoformat(r["start"]) + timedelta(days=int(r["days"]))
        stop = end - timedelta(days=(end.weekday()-1) % 7)
        if not cut or cut["date"] != stop.isoformat():
            raise ValueError("Wrong Tuesday total or date")
        totals = {p: float(cut[p]) for p in (*PLAYERS, "Paired")}
        if not all(map(isfinite, totals.values())):
            raise ValueError("Nonfinite Tuesday forecast")
        if stop == end and (int(cut["actual"]) != int(r["actual"]) or
                            any(totals[p] != float(r[p]) for p in totals)):
            raise ValueError("Tuesday endpoint changed the original window")
        uncut = float(r["Paired"])
        frozen = equal = totals["Paired"]
        if r["Market"]:
            row = paired[key(r)]
            leader = PRIOR_LEADERS[r["days"]]
            uncut = row["forecasts"][leader]
            today = opening(row)
            later = {p: totals[p] - today[p] for p in PLAYERS}
            frozen = today["Market"] + later[leader.removesuffix("Splice")]
            equal = today["Market"] + fsum(later.values()) / len(later)
        rows.append(dict(start=r["start"], missing=not r["Market"], actual=int(cut["actual"]),
                         forecasts=dict(Uncut=uncut, Frozen=frozen, EqualSplice=equal,
                                        Paired=totals["Paired"], Flat=0)))
    return rows


def tuesday_scores(rows, starts):
    subset = [r for r in rows if r["start"] in starts]
    missing = sum(r["missing"] for r in subset)//2
    flips = sum(r["forecasts"]["Uncut"] * r["forecasts"]["Frozen"] < 0 for r in subset)
    return dict(starts=len(starts), eligible=len(subset)//2, games=len(subset)//2-missing,
                missing=missing, flips=flips,
                scores=scores(subset, ("Uncut", "Frozen", "EqualSplice", "Paired", "Flat")))


def coverage(eligible, sample, starts):
    """Count scheduled opening pairs. Use Paired on both sides of a missing opener."""
    by_start = {start: dict(eligible=0, games=0) for start in starts}
    rows = [r for r in sample if r["start"] in by_start]
    fallback = rows.copy()
    missing = {}
    expected = Counter()
    for r in eligible:
        if r["start"] not in by_start:
            continue
        if r["Market"]:
            expected[r["start"], r["game_id"], r["team"]] += 1
            continue
        key = r["start"], r["game_id"]
        missing.setdefault(key, []).append(r)
        fallback.append(dict(forecasts=dict.fromkeys(MODELS, float(r["Paired"])),
                             actual=int(r["actual"])))
    if Counter((r["start"], r["game_id"], r["team"]) for r in rows) != expected:
        raise ValueError("Matched forecasts differ from eligible archive rows")
    for (start, _), pair in missing.items():
        if (len(pair) != 2 or pair[0]["team"] == pair[1]["team"] or
                pair[0]["team"] != pair[1]["opp"] or pair[1]["team"] != pair[0]["opp"]):
            raise ValueError("Missing opener must have two reciprocal team rows")
        by_start[start]["eligible"] += 1
    # forecast_pairs already checked both sides of each matched game.
    for start, count in Counter(r["start"] for r in rows).items():
        by_start[start]["games"] = count//2
        by_start[start]["eligible"] += count//2
    return dict(starts=len(starts), byStart=by_start, eligible=len(fallback)//2,
                games=len(rows)//2, missing=len(missing), matched=scores(rows), fallback=scores(fallback))


def omissions(samples, frozen):
    """Keep the archived rule fixed. The overlapping checks aren't independent tests."""
    leaders = Counter()
    equal = paired = 0
    for rows in samples:
        losses = {model: fsum((r["forecasts"][model] - r["actual"])**2 for r in rows)
                  for model in MODELS}
        leaders[min(losses, key=losses.get)] += 1
        equal += losses[frozen] < losses["EqualSplice"]
        paired += losses[frozen] < losses["Paired"]
    return dict(checks=sum(leaders.values()), leaders=leaders, beatEqual=equal, beatPaired=paired)


def diagnostics(eligible, sample):
    days = sample[0]["days"]
    frozen = PRIOR_LEADERS[days]
    rolling = calendar_starts(days, rolling=True)
    fixed = calendar_starts(days)
    cuts = csv.DictReader(checked((ROOT / "data/tuesday.csv").read_bytes(), TUESDAY_SHA))
    tuesday = tuesday_rows(eligible, sample, [r for r in cuts if r["days"] == days])
    teams = sorted({r["team"] for r in sample})
    weeks = [set(rolling[i:i+7]) for i in range(len(rolling)-6)]
    # Removing both sides retains whole opening games. A team may still appear
    # as a later opponent in another team's forecast.
    by_team = ([r for r in sample if team not in (r["team"], r["opp"])] for team in teams)
    by_week = ([r for r in sample if r["start"] not in week] for week in weeks)
    # December excludes the Market calibration starts. Dec 6 also clears
    # the known semifinal lookahead, but every historical outcome was inspected.
    cohorts = dict(all=rolling, calendar=fixed,
                   postCup=[s for s in rolling if s >= "2026-12-06"],
                   postCupCalendar=[s for s in fixed if s >= "2026-12-06"])
    # Match the Dec 21 weekday. At seven days this cut keeps only Monday's opener.
    monday = calendar_starts(days, first=date(2026, 11, 9))
    return dict(frozen=frozen, uninspectedStarts=0,
                **{name: coverage(eligible, sample, starts) for name, starts in cohorts.items()},
                postCalibration=coverage(eligible, sample, [s for s in rolling if s >= "2026-12-01"]),
                tuesday={name: tuesday_scores(tuesday, starts)
                         for name, starts in dict(cohorts, monday=monday).items()},
                leaveTeamOut=omissions(by_team, frozen), leaveWeekOut=omissions(by_week, frozen),
                risk=audit(sample, [r for r in eligible if not r["Market"]]))


def audit(rows, excluded):
    model = PRIOR_LEADERS[rows[0]["days"]]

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
    from compare_windows import _frozen_inputs
    from rotation import target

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
