"""Retrospective basketball controls on closed 2026–27 windows, without market inputs."""
import csv
import json
from collections import defaultdict
from datetime import date, timedelta

import numpy as np

import daily
from compare_windows import ROOT, league_drift
from depth import Book, Minutes
from depth_score import DEPTH
from depth_study import SOURCES, advance, checked, close_block, forecast_block, timeline
from forecast import MODELS, project
from ingest import TEAMS
from player_boxes import PLAYERS_SHA256
from rotation import VARIANTS, predict, read_reports, target, window
from rotation_study import INJURIES_SHA256, origins
from run_daily import frozen_season

FIRST = "2026-11-08"
CUTOFF = "2026-12-20"  # exclusive
AUDIT_SHA = "ac67aeb085cf5eac55a409df43014c38563a6e2a47125880d4d10504cdee5148"


def _shift(start, days):
    return (date.fromisoformat(start) + timedelta(days=days)).isoformat()


def _dates(opening):
    """Include one earlier, non-overlapping comparison where the season permits."""
    dates = set()
    for days in (7, 28):
        start = FIRST
        while _shift(start, days) <= CUTOFF:
            dates.add((start, days))
            prior = _shift(start, -days)
            if prior >= opening:
                dates.add((prior, days))
            start = _shift(start, 1)
    return sorted(dates)


def _features(book, segment, reports, start, minutes):
    fields = ("date", "home", "away", "neutral")
    schedule = [{k: g[k] for k in fields} for g in segment]
    x, sides = window(book, schedule, reports, start)
    fixtures = [tuple(g[k] for k in fields) for g in schedule]
    depth, audit = forecast_block(book, start, fixtures, reports, minutes)
    if not np.array_equal(x["Rotation"], depth["Rotation"]):
        raise ValueError("Inconsistent Rotation control")
    x.update(depth)
    return x, sides, audit


def _train(games, boxes, reports, changes, opening):
    """Use only completed prior seasons for the minutes and index coefficients."""
    events = timeline(games, changes)
    pending = next(events)
    book = Book()
    until, training, minutes = {}, defaultdict(list), defaultdict(Minutes)
    fitted = None
    for start, days in sorted(origins(games)):
        end = _shift(start, days)
        if start < until.get(days, "") or end > opening:
            raise ValueError("Training overlap")
        until[days] = end
        if start != fitted:
            pending = advance(book, events, pending, start, boxes)
            book.fit(start)
            fitted = start
        segment = [g for g in games if start <= g["date"] < end]
        if segment:
            x, _, audit = _features(book, segment, reports, start, minutes[days])
            training[days].append((x, np.array([v for g in segment for v in target(g)])))
            close_block(audit, boxes, minutes[days])
    advance(book, events, pending, opening, boxes)
    # No 2026–27 opening or transaction lists. Start with observed affiliations
    # and recent games only. A later appearance at another club updates ownership.
    book.owner = book.team.copy()
    book.since = dict.fromkeys(book.team, 0)
    return book, training, minutes


def _combine(row, rows):
    """Keep independent paths for reported and silent Rotation."""
    previous = rows.get((_shift(row["start"], -row["days"]), row["days"], row["team"]))
    row["Team"] = row["Paired"]
    row["Selected"] = row["Rotation"]
    row["Half"] = (row["Paired"] + row["Rotation"]) / 2
    row["Blend"] = row["Depth"] if row["days"] == 7 else .75 * row["Depth"] + .25 * row["Rotation"]
    for suffix in ("", "Silent"):
        model = "Rotation" + suffix
        prior = previous[model] - previous["Paired"] if previous else 0
        gap = row[model] - row["Paired"]
        row["Persistence" + suffix] = row[model] if gap * prior > 0 else (row[model] + row["Paired"]) / 2


def _replay(past, season, boxes, reports, changes, *, today_models=(), tuesday=False, box_lag=None):
    if box_lag is not None and (type(box_lag) is not int or box_lag not in (0, 1)):
        raise ValueError("Unsupported player lag")
    opening = season[0]["date"]
    book, training, minutes = _train(past, boxes, reports, changes, opening)
    events = timeline(season, {})
    pending = next(events)
    games = past + season
    rows = {}
    fitted = None
    if box_lag is not None:
        # Pin impacts through Nov 6 for both variants, before either evaluation.
        anchor = _shift(FIRST, -1)
        pending = advance(book, events, pending, anchor, boxes)
        book.fit(anchor)
        effects = {pid: rate[-1] for pid, rate in book.rates.items()}
    for start, days in _dates(opening):
        if box_lag is not None and start < FIRST:
            continue
        if start != fitted:
            through = _shift(start, -(box_lag or 0))
            pending = advance(book, events, pending, through, boxes)
            book.fit(start)
            if box_lag is not None:
                for pid, rate in book.rates.items():
                    rate[-1] = effects.get(pid, 0.)
                # The Worker has yesterday's team schedule even if player boxes lag.
                for g in season:
                    if through <= g["date"] < start:
                        book.last[g["home"]] = book.last[g["away"]] = date.fromisoformat(g["date"]).toordinal()
            fitted = start
        end = _shift(start, days)
        segment = [g for g in season if start <= g["date"] < end]
        x, sides, _ = _features(book, segment, reports, start, minutes[days])
        # Overlapping evaluation windows never update either fit.
        minutes[days].pending.clear()
        estimates = predict(training[days], x, (*VARIANTS, *DEPTH))
        estimates["RotationSilent"] = predict(
            training[days], {"Rotation": x["NoReports"]}, ("Rotation",))["Rotation"]
        teams = project(games, start, days)
        drift = league_drift(games, start)
        actual = np.array([v for g in segment for v in target(g)])
        for team in sorted(TEAMS):
            idx = [i for i, side in enumerate(sides) if side["team"] == team]
            control = teams[team]
            if len(idx) != control["games"]:
                raise ValueError("Mismatched team schedules")
            today = next((f["Paired"] for f in control["fixtures"] if f["date"] == start), None)
            row = dict(start=start, days=days, team=team, actual=int(actual[idx].sum()),
                       games=len(idx), today=today, Drift=drift * len(idx),
                       **{m: control[m] for m in MODELS},
                       **{m: float(values[idx].sum()) for m, values in estimates.items()})
            if today_models and today is not None:
                # Use this horizon's prediction for the opening game only.
                i, = [i for i in idx if sides[i]["date"] == start]
                row["opp"] = sides[i]["opp"]
                row.update({m + "Today": float(estimates[m][i]) for m in today_models})
            if tuesday and today is not None:
                # Last Tuesday at or before the endpoint. Keep the original model fit.
                stop = _shift(end, -((date.fromisoformat(end).weekday() - 1) % 7))
                keep = [i for i in idx if sides[i]["date"] < stop]
                row["cut"] = dict(date=stop, actual=int(actual[keep].sum()),
                                  Paired=sum(f["Paired"] for f in control["fixtures"] if f["date"] < stop),
                                  **{m: float(estimates[m][keep].sum()) for m in ("Rotation", "Depth", "NoMoves")})
            _combine(row, rows)
            rows[start, days, team] = row
    return [r for r in rows.values() if r["start"] >= FIRST]


def history(*, today_models=(), tuesday=False, box_lag=None):
    """All 30 teams at every closed origin, conditional on the realized schedule."""
    folder = ROOT / "private/records" / CUTOFF
    checked(folder / "audit.json", AUDIT_SHA)
    issued = json.loads((folder / "forecast.json").read_bytes())
    season = frozen_season(folder, issued)
    if any((g["date"] < CUTOFF) != (g[k] is not None) for g in season for k in ("h", "a")):
        raise ValueError("Incomplete season at cutoff")
    return _replay(daily.previous_seasons(), season, *training_inputs(),
                   today_models=today_models, tuesday=tuesday, box_lag=box_lag)


def training_inputs():
    """Read the same pinned player, report and roster captures for both fits."""
    boxes = json.loads(checked("private/players.json.gz", PLAYERS_SHA256))
    reports = read_reports(csv.DictReader(checked("private/injuries.csv", INJURIES_SHA256).decode().splitlines()))
    changes = {kind: csv.DictReader(checked("data/" + name, SOURCES[name]).decode().splitlines())
               for kind, name in (("trade", "trades.csv"), ("signing", "signings.csv"), ("opening", "opening.csv"))}
    return boxes, reports, changes


def tuesday_rows():
    """Rebuild the cutoff archive from the private captures without publishing raw books."""
    from blend_study import archive
    rows = {(r["start"], str(r["days"]), r["team"]): r for r in history(tuesday=True) if r["today"] is not None}
    for ref in archive():
        r = rows.pop((ref["start"], ref["days"], ref["team"]))
        if r["actual"] != int(ref["actual"]) or any(abs(r[k] - float(ref[k])) > 1e-8
                                                  for k in ("Paired", "Rotation", "Depth", "NoMoves")):
            raise ValueError("Original forecast changed")
        yield [ref[k] for k in ("game_id", "days", "team")] + [
            f"{v:.8f}" if isinstance(v, float) else v for v in r["cut"].values()]
    if rows:
        raise ValueError("Unmatched calendar rows")


def fixed_impact_scores(box_lag):
    """Stress only the two frozen splices, on the same complete opening games."""
    from blend_study import archive, PLAYERS
    rows = {(r["start"], str(r["days"]), r["team"]): r
            for r in history(today_models=PLAYERS, box_lag=box_lag) if r["today"] is not None}
    result = {}
    for days, model in (("7", "Rotation"), ("28", "NoMoves")):
        errors = []
        for ref in archive():
            if ref["days"] != days or not ref["Market"]:
                continue
            r = rows[ref["start"], days, ref["team"]]
            if (r["opp"] != ref["opp"] or r["actual"] != int(ref["actual"]) or
                    abs(r["Paired"] - float(ref["Paired"])) > 1e-8):
                raise ValueError("Changed test window")
            opener = float(ref["Market"]) - r["Paired"] + r["today"]
            errors.append(opener + r[model] - r[model+"Today"] - r["actual"])
        result[days] = dict(rows=len(errors), rmse=float(np.sqrt(np.mean(np.square(errors)))),
                            mae=float(np.mean(np.abs(errors))))
    return result


if __name__ == "__main__":
    import sys
    if sys.argv[1:] == ["--box-lag"]:
        print(json.dumps({lag: fixed_impact_scores(lag) for lag in (0, 1)}, allow_nan=False))
        sys.exit(0)
    writer = csv.writer(sys.stdout, lineterminator="\n")
    writer.writerow("game_id days team date actual Paired Rotation Depth NoMoves".split())
    writer.writerows(tuesday_rows())
