"""Reproduce or score the December 21 prospective basketball forecasts. See FORWARD.md."""
import argparse
import csv
import hashlib
import io
import json
from collections import Counter
from datetime import date, datetime, timedelta
from math import sqrt
from pathlib import Path
from statistics import mean

import numpy as np

import ingest
from forecast import contributions, project
from study import bounds


START = date(2026, 12, 21)
REST_DAY = (START - timedelta(days=1)).isoformat()
DAYS = (7, 28)
FROZEN_SHA256 = "c7e96f65545c408f62664053f3d3c9d6b87f84ffe8ec2263b19c283bf7ba6d2b"


def end(days):
    if days not in DAYS:
        raise ValueError("Unknown horizon")
    return (START + timedelta(days=days)).isoformat()


def schedule(games):
    return sorted([g["date"], g["home"], g["away"], g["neutral"]] for g in games
                  if REST_DAY <= g["date"] < end(28))


def build():
    """Replay the original December 19 fit, retaining only the prospective totals."""
    snapshot = json.loads(Path("web/study.json").read_bytes())
    raw = Path("private/games.json").read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    if (digest != snapshot["gamesHash"] or snapshot["through"] != "2026-12-18"
            or snapshot["start"] != "2026-12-19"):
        raise ValueError("Expected the original study inputs")
    games = json.loads(raw)
    projections = project(games, snapshot["start"], 30)
    if set(projections) != ingest.TEAMS:
        raise ValueError("Expected all 30 teams")

    data = Path("data/windows.csv").read_bytes()
    validation = [r for r in csv.DictReader(data.decode().splitlines()) if r["split"] == "validation"]
    windows = {}
    for days in DAYS:
        report = snapshot["reports"][str(days)]
        residuals = [(int(r["actual"]) - float(r["Paired"])) / sqrt(int(r["games"]))
                     for r in validation if int(r["days"]) == days and int(r["games"])]
        if report["selected"] != "Paired" or len(residuals) != report["validationN"]:
            raise ValueError("Expected original Paired calibration")
        quantiles = np.quantile(residuals, [0.1, 0.9])
        teams = {}
        for team, rows in projections.items():
            values = [r["Paired"] for r in rows["fixtures"]
                      if START.isoformat() <= r["date"] < end(days)]
            estimate = sum(values)
            low, high = bounds(estimate, len(values), quantiles)
            teams[team] = dict(games=len(values), estimate=round(estimate, 6),
                               low=round(float(low), 6), high=round(float(high), 6))
        windows[str(days)] = dict(endExclusive=end(days), teams=teams)
    return dict(model="Paired", through=snapshot["through"], fitOrigin=snapshot["start"],
                historyGames=sum(g["date"] < snapshot["start"] for g in games),
                gamesHash=digest, windowsHash=hashlib.sha256(data).hexdigest(),
                start=START.isoformat(), windows=windows, schedule=schedule(games))


def read_freeze():
    raw = Path("data/forward.json").read_bytes()
    if hashlib.sha256(raw).hexdigest() != FROZEN_SHA256:
        raise ValueError("Forecast file differs from the original freeze")
    frozen = json.loads(raw)
    issued = datetime.fromisoformat(frozen["issuedUtc"])
    if issued.astimezone(ingest.EASTERN).date() >= START:
        raise ValueError("Late issuance")
    return frozen


def today():
    return datetime.now(ingest.EASTERN).date()


def check_closed(days, current):
    if current.isoformat() < end(days):
        raise ValueError(f"Wait for {end(days)} Eastern and all final boxes")


def score(frozen, games, days):
    check_closed(days, today())
    expected = [row for row in frozen["schedule"] if row[0] < end(days)]
    if [row for row in schedule(games) if row[0] < end(days)] != expected:
        raise ValueError("Schedule differs from freeze, including the prior rest day")
    window = [g for g in games if START.isoformat() <= g["date"] < end(days)]
    return dict(days=days, freezeHash=FROZEN_SHA256,
                **metrics(frozen["windows"][str(days)]["teams"], window))


def metrics(estimates, games):
    """Score the supplied closed window without refitting either forecast."""
    actual = Counter()
    for g in games:
        if g["h"] is None or g["a"] is None:
            raise ValueError("Incomplete final boxes")
        actual[g["home"]] += sum(contributions(g["h"], g["a"]).values())
        actual[g["away"]] += sum(contributions(g["a"], g["h"]).values())

    teams = {team: dict(row, actual=actual[team]) for team, row in estimates.items()}
    errors = [r["estimate"] - r["actual"] for r in teams.values()]
    return dict(teams=teams,
                rmse=sqrt(mean(e * e for e in errors)), mae=mean(map(abs, errors)),
                bias=mean(errors), coverage=mean(r["low"] <= r["actual"] <= r["high"]
                                                 for r in teams.values()))


def evaluate(days, folder):
    check_closed(days, today())
    frozen = read_freeze()
    hashes = {}

    def rows(filename):
        data = (folder / filename).read_bytes()
        hashes[filename] = hashlib.sha256(data).hexdigest()
        return csv.DictReader(io.StringIO(data.decode("utf-8-sig")))

    fixtures = [r for r in rows("nba_schedule_2027.csv") if REST_DAY <= r["game_date"] < end(days)]
    # Use the existing final-box checks for these dates only. Never refresh training inputs.
    through = (START + timedelta(days=days - 1)).isoformat()
    games = ingest.normalize(fixtures, rows("team_box_2027.csv"), through=through)
    return dict(score(frozen, games, days), observations=hashes)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("verify")
    scoring = commands.add_parser("score")
    scoring.add_argument("days", type=int, choices=DAYS)
    scoring.add_argument("folder", type=Path)
    args = parser.parse_args()
    try:
        if args.command == "verify":
            original = read_freeze()
            del original["issuedUtc"]
            if original != build():
                raise ValueError("Reproduction differs from freeze")
            print("Matched both windows and all 30 teams")
        else:
            print(json.dumps(evaluate(args.days, args.folder), indent=2, allow_nan=False))
    except (ValueError, OSError) as exc:
        parser.error(str(exc))
