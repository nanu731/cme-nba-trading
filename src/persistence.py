"""Test whether repeated Paired and Rotation disagreements improve game forecasts."""
import csv
import json
import sys
from collections import Counter, defaultdict
from datetime import date, timedelta
from math import fsum

from depth_score import ALL, _checked, _rmse
from depth_study import ARCHIVE, FORECAST_SHA, checked
from rotation_study import archived, generate


PARENTS = ("Paired", "Rotation")
METHODS = (*PARENTS, "Half", "Persistence")


def forecasts(rows):
    """One season and horizon per call. Each team has a row at every frozen start."""
    previous = {}
    for row in sorted(rows, key=lambda r: r["start"]):
        team = row["team"]
        gap = row["Rotation"] - row["Paired"]
        prior = previous.get(team, 0)
        continued = (prior < 0 and gap < 0) or (prior > 0 and gap > 0)
        estimate = row["Rotation"] if continued else row["Half"]
        yield dict(row, gap=gap, continued=continued, Persistence=estimate)
        previous[team] = gap


def _summary(rows, methods=METHODS):
    models = {}
    if rows:
        for name in methods:
            errors = [r[name] - r["actual"] for r in rows]
            models[name] = dict(rmse=_rmse(rows, name), mae=fsum(map(abs, errors)) / len(rows),
                                bias=fsum(errors) / len(rows))
    return dict(n=len(rows), models=models)


def _directions(rows):
    return dict(higher=_summary([r for r in rows if r["gap"] > 0]),
                lower=_summary([r for r in rows if r["gap"] < 0]))


def _estimates(source, days):
    rows = list(forecasts(source))
    for r in rows:
        # Reproduce the earlier validation-selected Depth blend without a new search.
        r["Blend"] = r["Depth"] if days == 7 else .75 * r["Depth"] + .25 * r["Rotation"]
    return rows


def _season(source, days):
    rows = _estimates(source, days)
    starts = defaultdict(list)
    periods = defaultdict(list)
    opening = rows[0]["start"]
    first = date.fromisoformat(opening)
    for r in rows:
        starts[r["start"]].append(r)
        elapsed = (date.fromisoformat(r["start"]) - first).days
        r["period"] = (first + timedelta(days=elapsed - elapsed % 28)).isoformat()
        periods[r["period"]].append(r)

    def compare(sample):
        return {m: _rmse(sample, m) for m in METHODS}

    # Omit from scoring only. Each issued estimate retains its true previous start.
    def omissions(field):
        keys = sorted({r[field] for r in rows})
        return {key: compare([r for r in rows if r[field] != key]) for key in keys}

    picks = [max(block, key=lambda r: abs(r["gap"])) for block in starts.values()]
    other = [r for r in rows if not r["continued"]]
    largest = dict(**_summary(picks), **_directions(picks),
                   teams=Counter(r["team"] for r in picks),
                   byStart={r["start"]: dict(team=r["team"], gap=r["gap"]) for r in picks})
    return dict(**_summary(rows, (*ALL, "Persistence")), games=sum(r["games"] for r in rows) // 2,
                periods={start: compare(block) for start, block in periods.items()},
                omitPeriod=omissions("period"), omitTeam=omissions("team"),
                continued=_summary([r for r in rows if r["continued"]]),
                other=_summary(other), opening=_summary(starts[opening]),
                changed=_summary([r for r in other if r["start"] != opening]),
                **_directions(rows), largest=largest)


def qualifies(report):
    """Require the full 1% on each test horizon and a strict win on every sensitivity check."""
    for days in ("7", "28"):
        for split in ("validation", "test"):
            sample = report[days][split]
            models = sample["models"]
            for ref in PARENTS:
                candidate, parent = models["Persistence"]["rmse"], models[ref]["rmse"]
                if candidate >= parent or (split == "test" and candidate > .99 * parent):
                    return False
                for key in ("omitPeriod", "omitTeam"):
                    if any(v["Persistence"] >= v[ref] for v in sample[key].values()):
                        return False
    return True


def _groups():
    raw = checked(ARCHIVE, FORECAST_SHA)
    return _checked(list(csv.DictReader(raw.decode().splitlines())))


def availability(replay):
    """Hold Rotation training fixed and recompute each Persistence path independently."""
    original = archived()
    if len(original) != len(replay):
        raise ValueError("Incomplete availability replay")
    by_key = {}
    for base, row in zip(original, replay):
        if any(row[k] != v for k, v in base.items()):
            raise ValueError("Availability replay changed the frozen control")
        by_key[row["split"], row["days"], row["start"], row["team"]] = row

    results = {}
    for (split, days), source in _groups().items():
        rows = _estimates(source, days)
        inputs = []
        for row in rows:
            value = by_key[split, days, row["start"], row["team"]]["Silent"]
            inputs.append(dict(row, Rotation=value, Half=(row["Paired"] + value) / 2))
        for row, alternate in zip(rows, forecasts(inputs)):
            row["RotationSilent"] = alternate["Rotation"]
            row["PersistenceSilent"] = alternate["Persistence"]
        summary = _summary(rows, (*ALL, "Persistence", "RotationSilent", "PersistenceSilent"))
        summary["changed"] = {m: sum(r[m] != r[m + "Silent"] for r in rows)
                              for m in ("Rotation", "Persistence")}
        results.setdefault(days, {})[split] = summary
    return results


def evaluate():
    groups = _groups()
    report = {str(days): {split: _season(groups[split, days], days) for split in ("validation", "test")}
              for days in (7, 28)}
    report["qualifies"] = qualifies(report)
    return report


if __name__ == "__main__":
    if sys.argv[1:] == ["--availability"]:
        result = availability(generate(compare_reports=True))
    elif not sys.argv[1:]:
        result = evaluate()
    else:
        sys.exit("Use --availability for the private injury replay or no arguments to rescore")
    print(json.dumps(result, allow_nan=False, indent=2))
