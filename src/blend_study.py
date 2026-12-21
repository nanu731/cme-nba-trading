"""Compare fixed Market/player combinations on the original matched team windows."""
import argparse
import csv
import hashlib
import io
import json
from datetime import date, timedelta
from math import fsum, isfinite, sqrt
from operator import itemgetter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
INPUTS = ROOT / "data/blend_inputs.csv"
SUMMARY = ROOT / "web/blends.json"
MARKET_SHA = "edf3eb8674484cc433976860ce14f14d985c0fa377704dc78caa90faa84a2960"
INPUT_SHA = "18e7afd4a0f504c719eee9f3284b628c82597e3dfdea70984f23df7d7f3ebc6f"
PLAYERS = ("NoMoves", "Depth", "Rotation")
COMBOS = tuple(m + kind for m in PLAYERS for kind in ("Half", "Splice"))
KEY = ("game_id", "start", "days", "team")
TODAY = ("RotationToday", "NoMovesToday", "DepthToday", "PairedToday")
# All November selection windows finish before December evaluation begins.
WEEKLY_SPLITS = (("november", "2026-11-08", "2026-11-24"),
                 ("december", "2026-12-01", "2026-12-13"))


def checked(raw, digest):
    if hashlib.sha256(raw).hexdigest() != digest:
        raise ValueError("Frozen forecast archive changed")
    return raw.decode().splitlines()


def archive():
    raw = (ROOT / "data/market_windows.csv").read_bytes()
    return list(csv.DictReader(checked(raw, MARKET_SHA)))


def opening_games(source, controls):
    """Verify the private refit against the archived team windows before taking one game."""
    indexed = {(r["start"], r["days"], r["team"]): r for r in controls if r["today"] is not None}
    output = io.StringIO()
    writer = csv.writer(output, lineterminator="\n")
    writer.writerow((*KEY, *TODAY))
    for r in source:
        original = indexed.pop((r["start"], int(r["days"]), r["team"]), None)
        if (original is None or original["opp"] != r["opp"] or original["actual"] != int(r["actual"])
                or original["games"] != int(r["games"]) or any(
                    abs(original[m] - float(r[m])) > 1e-8 for m in (*PLAYERS, "Paired"))):
            raise ValueError("Private replay changed the frozen control")
        if r["Market"]:
            values = dict(original, PairedToday=original["today"])
            writer.writerow([*(r[k] for k in KEY), *(f"{values[m]:.8f}" for m in TODAY)])
    if indexed:
        raise ValueError("Unmatched opening game")
    return output.getvalue().encode()


def market_opening(row, today):
    return row["Market"] - row["Paired"] + today["PairedToday"]


def combine(row, today):
    market_game = market_opening(row, today)
    predictions = {}
    for player in PLAYERS:
        predictions[player + "Half"] = (row[player] + row["Market"]) / 2
        predictions[player + "Splice"] = row[player] - today[player + "Today"] + market_game
    return predictions


def matched(source, lines):
    key = itemgetter(*KEY)
    inputs = {}
    for r in csv.DictReader(lines):
        values = {m: float(r[m]) for m in TODAY}
        if key(r) in inputs or not all(map(isfinite, values.values())):
            raise ValueError("Invalid opening game")
        inputs[key(r)] = values

    columns = tuple(source[0])
    models = columns[columns.index("Market"):]
    rows = []
    for r in source:
        if not r["Market"]:
            continue
        if key(r) not in inputs:
            raise ValueError("Missing opening game")
        forecasts = {m: float(r[m]) for m in models}
        today = inputs.pop(key(r))
        forecasts.update(combine(forecasts, today))
        rows.append(dict(game_id=r["game_id"], start=r["start"], days=r["days"], team=r["team"],
                         opp=r["opp"], today=today, actual=int(r["actual"]), forecasts=forecasts))
    if inputs:
        raise ValueError("Extra opening game")
    return rows


def score(rows, eligible):
    models = {}
    for name in rows[0]["forecasts"]:
        errors = [r["forecasts"][name] - r["actual"] for r in rows]
        models[name] = dict(rmse=sqrt(fsum(x*x for x in errors) / len(rows)),
                            mae=fsum(map(abs, errors)) / len(rows))

    def rmse(name):
        return models[name]["rmse"]

    return dict(games=len(rows)//2, eligible=eligible, dates=len({r["start"] for r in rows}),
                models=models, bestCombo=min(COMBOS, key=rmse), bestOverall=min(models, key=rmse))


def week_omissions(sample, eligible):
    # Consecutive starts reuse many outcomes. Remove a full week of start
    # dates at a time and slide the omitted interval by one calendar day.
    first = date.fromisoformat(min(r["start"] for r in sample))
    last = date.fromisoformat(max(r["start"] for r in sample))
    calendar_days = (last - first).days + 1
    for offset in range(calendar_days - 7 + 1):
        left = (first + timedelta(days=offset)).isoformat()
        right = (first + timedelta(days=offset+7)).isoformat()
        subset = [r for r in sample if not left <= r["start"] < right]
        count = sum(not left <= r["start"] < right for r in eligible)//2
        yield score(subset, count)


def evaluate():
    source = archive()
    rows = matched(source, checked(INPUTS.read_bytes(), INPUT_SHA))
    result = {}
    for days in ("7", "28"):
        sample = [r for r in rows if r["days"] == days]
        eligible = [r for r in source if r["days"] == days]
        report = score(sample, len(eligible)//2)
        wins = dict.fromkeys(COMBOS, 0)
        for omitted in sorted({r["start"] for r in sample}):
            subset = [r for r in sample if r["start"] != omitted]
            count = sum(r["start"] != omitted for r in eligible)//2
            wins[score(subset, count)["bestCombo"]] += 1
        report["leaveOneOut"] = wins
        weekly = dict.fromkeys(COMBOS, 0)
        for omitted in week_omissions(sample, eligible):
            weekly[omitted["bestCombo"]] += 1
        report["leaveWeekOut"] = weekly
        if days == "7":
            for label, first, last in WEEKLY_SPLITS:
                subset = [r for r in sample if first <= r["start"] <= last]
                count = sum(first <= r["start"] <= last for r in eligible)//2
                report[label] = score(subset, count)
        result[days] = report
    return result


def render(result):
    return json.dumps(result, separators=(",", ":"), allow_nan=False) + "\n"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--replay", action="store_true", help="regenerate inputs using private captures")
    parser.add_argument("--write", action="store_true", help="regenerate public summary")
    args = parser.parse_args()
    if args.replay:
        from market_history import history

        data = opening_games(archive(), history(today_models=PLAYERS))
        checked(data, INPUT_SHA)
        INPUTS.write_bytes(data)
    summary = render(evaluate())
    if args.write:
        SUMMARY.write_text(summary)
    elif SUMMARY.read_text() != summary:
        raise ValueError("Market blend summary changed")
    print("Verified six fixed combinations on both Market samples")
