"""Build the frozen Rotation experiment or rescore the archived team forecasts offline."""
import csv
import gzip
import hashlib
import io
import json
import sys
from collections import defaultdict
from datetime import date, timedelta

import numpy as np

from compare_windows import ROOT, _frozen_inputs, league_drift
from forecast import MODELS
from ingest import TEAMS
from player_boxes import PLAYERS_SHA256
from rotation import VARIANTS, features, predict, read_reports, target
from rotation_score import score

INJURIES_SHA256 = "3c1a9430c864d9af36869aa5bae4daec1772e29b10a813778ff17611d828a57d"
ARCHIVE = ROOT / "data/rotation_windows.csv"
ARCHIVE_SHA = "c918f438a09b3dc727a27ddf2023395a0e6940c2fe54b6e88e1edc889d4c8c89"
PUBLIC = ROOT / "web/rotation.json"
COUNTS = ("days", "actual", "games", "out", "reported", "changed", "fallback")


def origins(games):
    dates = {}
    for season, split in [(2022, "train"), (2023, "train"), (2024, "validation"), (2025, "test")]:
        days = [date.fromisoformat(g["date"]) for g in games if g["season"] == season]
        for n in (7, 28):
            start, step = min(days), timedelta(days=n)
            while start + step <= max(days) + timedelta(days=1):
                dates[start.isoformat(), n] = split
                start += step
    return dates


def blocks(extra=()):
    games, _ = _frozen_inputs()
    raw = gzip.decompress((ROOT / "private/players.json.gz").read_bytes())
    injury = (ROOT / "private/injuries.csv").read_bytes()
    if hashlib.sha256(raw).hexdigest() != PLAYERS_SHA256 or hashlib.sha256(injury).hexdigest() != INJURIES_SHA256:
        raise ValueError("Expected the frozen player and injury captures")
    reports = read_reports(csv.DictReader(injury.decode().splitlines()))
    dates = origins(games)
    dates.update({key: "forward" for key in extra})
    for start, n, x, audit, segment in features(games, json.loads(raw), reports, dates):
        yield dates[start, n], start, n, x, audit, segment


def generate(*, compare_reports=False):
    training, until, rows = defaultdict(list), {}, []
    for split, start, n, x, audit, segment in blocks():
        if n in until and start < until[n]:
            raise ValueError("Training window overlaps a prediction")
        until[n] = (date.fromisoformat(start) + timedelta(days=n)).isoformat()
        if split != "train":
            p = predict(training[n], x)
            if compare_reports:
                # Change only the inputs for this forecast. Every fit sees the same past.
                if any(side["date"] != start and side["out"] for side in audit):
                    raise ValueError("Expected only same-day injury adjustments")
                silent = predict(training[n], {"Rotation": x["NoReports"]}, ("Rotation",))
                p["Silent"] = silent["Rotation"]
        actual = np.array([value for g in segment for value in target(g)])
        if split != "train":
            sides = defaultdict(list)
            for i, r in enumerate(audit):
                sides[r["team"]].append(i)
            for team in sorted(TEAMS):
                idx = sides[team]
                # Each team's error can be affected by its own lineup and its opponent's.
                rows.append(dict(
                    split=split, days=n, start=start, team=team, games=len(idx),
                    actual=int(actual[idx].sum()),
                    out=sum(audit[i]["out"] + audit[i ^ 1]["out"] for i in idx),
                    reported=sum(audit[i]["reported"] for i in idx),
                    changed=sum(audit[i]["out"] > 0 for i in idx),
                    fallback=sum(audit[i]["fallback"] for i in idx),
                    **{m: round(float(p[m][idx].sum()), 8) for m in p}))
        if segment:
            training[n].append((x, actual))
    return rows


def qualifies(report):
    """Require a one percent gain overall and positive gains on every date omission."""
    if not report["weights"]["Selected"]["Rotation"]:
        return False
    for ref in ("Paired", "Team"):
        g = report["gains"]["Selected"][ref]
        if g["gain"] < .01 * report["models"][ref]["rmse"] or g["minGain"] <= 0:
            return False
    return True


def sensitivity(test):
    """Exploratory only. Compare identical calendar spans and retain neighboring dates."""
    dates = sorted({r["start"] for r in test})
    codes = sorted(TEAMS)
    block = sorted(test, key=lambda r: (r["start"], r["team"]))
    # How often does the model put teams in the right order? Ties get equal credit.
    order = {}
    i, j = np.triu_indices(len(codes), k=1)
    for key in ("actual", "Paired", "Adjusted", "Rotation"):
        values = np.array([r[key] for r in block]).reshape(len(dates), len(codes))
        order[key] = np.sign(values[:, i] - values[:, j])
    realized = order.pop("actual")
    rank = {m: float(((1 + (v * realized)[realized != 0])/2).mean()) for m, v in order.items()}
    squared = np.array([[(r[m] - r["actual"]) ** 2 for m in ("Paired", "Rotation")]
                        for r in block]).reshape(len(dates), len(codes), 2)
    mse = squared.mean(axis=1)
    gap = mse[:, 0] - mse[:, 1]
    tail = dates.index("2026-03-10")
    pairs = (mse + np.roll(mse, -1, axis=0)) / 2
    draws = np.random.default_rng(20261220).integers(len(dates), size=(10000, len(dates)//2))
    resampled = np.sqrt(pairs[draws].mean(axis=1))
    return dict(pairAccuracy=rank, orderedPairs=int(np.count_nonzero(realized)),
                finalShare=float(gap[tail:].sum()/gap.sum()) if gap.sum() else None,
                earlierRmse=np.sqrt(mse[:tail].mean(axis=0)).tolist(),
                adjacent=np.quantile(resampled[:, 0] - resampled[:, 1], [.025, .975]).tolist(),
                teams=dict(zip(codes, np.sqrt(squared.mean(axis=0)).round(4).tolist())))


def evaluate(rows):
    games, groups = _frozen_inputs()
    baseline = {}
    for (split, days, start), block in groups.items():
        drift = league_drift(games, start)
        for r in block:
            baseline[split, days, start, r["team"]] = dict(
                Drift=drift * int(r["games"]), **{m: float(r[m]) for m in MODELS})
    joined = []
    for r in rows:
        if not (0 <= r["changed"] <= r["reported"] <= r["games"]
                and 0 <= r["fallback"] <= r["games"] and r["changed"] <= r["out"]):
            raise ValueError("Invalid report coverage")
        key = (r["split"], r["days"], r["start"], r["team"])
        joined.append(dict(r, **baseline[key]))
    results = score(joined)
    for n, report in results.items():
        report["qualifies"] = qualifies(report)
        report["sensitivity"] = sensitivity([r for r in joined if r["days"] == int(n) and r["split"] == "test"])
        report["coverage"] = {}
        for split in ("validation", "test"):
            subset = [r for r in rows if r["days"] == int(n) and r["split"] == split]
            report["coverage"][split] = {
                k: sum(r[k] for r in subset) for k in ("games", "reported", "changed", "fallback")}
    return results


def archived():
    if hashlib.sha256(ARCHIVE.read_bytes()).hexdigest() != ARCHIVE_SHA:
        raise ValueError("Expected the complete historical Rotation forecasts")
    with ARCHIVE.open() as f:
        return [dict(r, **{k: int(r[k]) for k in COUNTS}, **{m: float(r[m]) for m in VARIANTS})
                for r in csv.DictReader(f)]


def snapshot(results):
    # The browser needs only aggregate statistics. Keep full block diagnostics offline.
    compact = {}
    for n, r in results.items():
        gain = r["gains"]["Selected"]["Paired"]
        compact[n] = dict(n=r["n"], blocks=r["blocks"], weights=r["weights"]["Selected"],
                          qualifies=r["qualifies"], coverage=r["coverage"]["test"], outN=r["outN"],
                          wins=gain["wins"], minGain=gain["minGain"], ci95=gain["ci95"],
                          sensitivity=r["sensitivity"],
                          models={m: {k: round(r["models"][m][k], 4) for k in ("validation","rmse","mae")}
                                  for m in ("Paired","Adjusted","Rotation","NoReports","NoMatchup","Half","Selected")})
    return json.dumps(compact, allow_nan=False, separators=(",", ":")) + "\n"


if __name__ == "__main__":
    if sys.argv[1:] not in ([], ["--build"]):
        sys.exit("Use --build with the pinned private inputs or no arguments to rescore")
    build = bool(sys.argv[1:])
    rows = generate() if build else archived()
    results = evaluate(rows)
    if build:
        with io.StringIO() as f:
            writer = csv.DictWriter(f, fieldnames=rows[0], lineterminator="\n")
            writer.writeheader()
            writer.writerows(rows)
            output = f.getvalue().encode()
        if hashlib.sha256(output).hexdigest() != ARCHIVE_SHA:
            sys.exit("Different forecasts. Check the runtime and input files.")
        ARCHIVE.write_bytes(output)
        PUBLIC.write_text(snapshot(results))
    elif PUBLIC.read_text() != snapshot(results):
        sys.exit("Public Rotation summary differs from the archived forecasts")
    for n, r in results.items():
        print(n, "days", r["weights"]["Selected"], "qualifies", r["qualifies"], r["coverage"])
        print("model       validation    test     MAE    bias    affected")
        for m, values in r["models"].items():
            print(f"{m:12}", *(f"{values[k]:7.2f}" for k in ("validation","rmse","mae","bias","outRmse")))
        print("Error correlations", r["errorCorrelation"], "forecast correlations", r["forecastCorrelation"])
        for m, ref in (("Rotation","Paired"), ("Rotation","NoReports"), ("Rotation","NoMatchup"),
                       ("Half","Paired"), ("Selected","Paired")):
            print(m, "vs", ref, {k:v for k,v in r["gains"][m][ref].items() if k != "byStart"})
