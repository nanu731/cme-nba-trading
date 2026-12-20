"""Walk forward on identical Rotation windows. Re-score saved forecasts without private data."""
import csv
import gzip
import hashlib
import io
import json
import sys
from collections import defaultdict
from datetime import date, timedelta

import numpy as np

from compare_windows import ROOT, _frozen_inputs
from depth import Book, Minutes, allocations, availability, pools, loss, LEARNED
from depth_score import DEPTH, score
from ingest import TEAMS
from player_boxes import PLAYERS_SHA256
from rotation import matchup, ordinal, predict, read_reports, target
from rotation_study import INJURIES_SHA256, archived, origins

ARCHIVE = ROOT / "data/depth_windows.csv"
FORECAST_SHA = "77f0770fc74edd6aca2a7dd181c84130e07dabd4b023d761f25c70c74d01783d"
SUMMARY = ROOT / "web/depth.json"
SOURCES = {
    "opening.csv": "09ea2b2d5d2e930b7e38d848f12c5cb16967a43e09786b55eab8d9b54722ac12",
    "trades.csv": "bc3d7174c3c7c5a8bc07805771342812a2a8e1cb459e4a5da751ae89d6224568",
    "signings.csv": "eb69aaf06dd0bdfcc768cd22d5bbd7d479e4b2874eb61253a7a595aeaaee3e91",
}
MODELS = (*DEPTH, "Rotation")


def checked(name, expected):
    path = ROOT / name
    raw = path.read_bytes()
    if path.suffix == ".gz":
        raw = gzip.decompress(raw)
    if hashlib.sha256(raw).hexdigest() != expected:
        raise ValueError(f"Changed source {name}")
    return raw


def timeline(games, changes):
    """After the final on each day apply trades, then signings and waivers, then roster lists."""
    events = [(g["date"], "game", g) for g in games]
    for kind in ("trade", "signing", "opening"):
        opening = defaultdict(dict)
        for row in changes.get(kind,()):
            if row["team"] not in TEAMS and not (kind == "signing" and row["team"] == ""):
                raise ValueError("Unknown roster destination")
            if kind == "opening":
                roster = opening[row["date"]]
                pid = int(row["id"])
                if pid in roster:
                    raise ValueError("Player listed twice")
                roster[pid] = row["team"]
            else:
                events.append((row["date"], kind, row))
        for day, roster in opening.items():
            if any(not 12 <= list(roster.values()).count(t) <= 20 for t in TEAMS):
                raise ValueError("Incomplete opening roster")
            events.append((day, kind, roster))
    return iter(sorted(events, key=lambda e:e[0]))


def advance(h, events, pending, start, boxes):
    last = None
    while pending and pending[0] < start:
        day, kind, row = pending
        if last != day:
            before = {}
            last = day
        if kind == "game":
            # A player can debut for the acquiring club on the recorded trade date.
            for team in (row["home"],row["away"]):
                for pid,*_ in boxes[day+"|"+team]:
                    before[pid] = h.owner.get(pid)
            h.observe(row, boxes[day+"|"+row["home"]], boxes[day+"|"+row["away"]])
        elif kind == "opening":
            # Opening lists replace the prior season's membership, retaining individual rates.
            h.owner.clear()
            for pid, team in row.items():
                h.move(day, pid, team, kind)
        else:
            pid = int(row["id"])
            if kind == "trade" and before.get(pid):
                h.traded[before[pid]] = ordinal(day)
            h.move(day, pid, row["team"], kind)
        pending = next(events, None)
    return pending


def forecast_block(h, start, schedule, reports, minutes):
    """No outcomes, future starters or future transaction records enter this function."""
    last = h.last.copy()
    recent = availability(reports,start)
    roles = {}
    x = {m:[] for m in MODELS}
    audit = []
    for day, home, away, neutral in schedule:
        yesterday = ordinal(day)-1
        rest = int(last.get(away) == yesterday) - int(last.get(home) == yesterday)
        last[home] = last[away] = yesterday+1
        production = []
        for team, other in ((home,away),(away,home)):
            if team not in roles:
                roles[team] = pools(h, team)
            projections = allocations(h,team,other,start,day,reports,recent,minutes,roles[team])
            production.append({m:h.production(team,projections[m]) for m in MODELS})
            audit.append((day, team, roles[team], projections))
        for i, sign in enumerate((1,-1)):
            for m in MODELS:
                _, features = matchup(production[i][m],production[1-i][m],sign*int(not neutral),sign*rest)
                x[m].append(features)
    return {m:np.asarray(rows) for m,rows in x.items()}, audit


def close_block(audit, boxes, minutes):
    """Compare both rosters to every player in the actual game, including surprise additions."""
    stats = defaultdict(list)
    outcomes = defaultdict(list)
    for i, (day, team, roles, projections) in enumerate(audit):
        realized = {p:mins for p,mins,*_ in boxes[day+"|"+team]}
        norm = 240/sum(realized.values())
        for m in LEARNED:
            outcomes[m].append([norm*realized.get(p,0) for p in roles[m != "NoMoves"]])
        old, over_old = loss(projections["Rotation"],realized)
        new, over_new = loss(projections["Depth"],realized)
        stats[team].append((i,old,new,over_old,over_new))
    minutes.close(outcomes)
    return stats


def generate():
    games, _ = _frozen_inputs()
    boxes = json.loads(checked("private/players.json.gz",PLAYERS_SHA256))
    reports = read_reports(csv.DictReader(checked("private/injuries.csv",INJURIES_SHA256).decode().splitlines()))
    changes = {kind:csv.DictReader(checked("data/" + name, SOURCES[name]).decode().splitlines())
               for kind,name in (("trade","trades.csv"),("signing","signings.csv"),("opening","opening.csv"))}
    events = timeline(games,changes)
    pending = next(events)
    old = {(r["start"],r["days"],r["team"]):r["Rotation"] for r in archived()}
    dates = origins(games)
    h = Book()
    heads, training, until = defaultdict(Minutes), defaultdict(list), {}
    rows = []
    fitted = None
    for start,n in sorted(dates):
        split = dates[start,n]
        if start < until.get(n,""):
            raise ValueError("Training overlap")
        until[n] = (date.fromisoformat(start)+timedelta(days=n)).isoformat()
        if fitted != start:
            pending = advance(h,events,pending,start,boxes)
            h.fit(start)
            fitted = start
        segment = sorted([g for g in games if start <= g["date"] < until[n]],key=lambda g:g["date"])
        if not segment:
            continue
        schedule = [(g["date"],g["home"],g["away"],g["neutral"]) for g in segment]
        x, audit = forecast_block(h,start,schedule,reports,heads[n])
        if split != "train":
            p = predict(training[n],x,MODELS)
        # Never train across horizons. A weekly label may fall inside a longer open forecast.
        y = np.array([v for g in segment for v in target(g)])
        training[n].append((x,y))
        stats = close_block(audit, boxes, heads[n])
        if split == "train":
            continue
        for team in sorted(TEAMS):
            idx = [r[0] for r in stats[team]]
            if abs(p["Rotation"][idx].sum()-old[start,n,team]) > 1e-6:
                raise ValueError("Original Rotation changed")
            rows.append(dict(
                split=split, days=n, start=start, team=team, games=len(idx), actual=int(y[idx].sum()),
                **{m:round(float(p[m][idx].sum()),8) for m in DEPTH},
                **{key:round(sum(r[j] for r in stats[team]),8) for j,key in
                   enumerate(("missOld","missNew","overOld","overNew"),1)},
                tradeGames=len(idx) if ordinal(start)-h.traded.get(team,0) <= 28 else 0))
    return rows


def snapshot(report):
    # Keep player information and the full set of diagnostics outside the public bundle.
    compact = {}
    for n,r in report.items():
        compact[n] = {k:r[k] for k in ("n","blocks","wins","teamWins","phases","periods","depthWeight",
                                        "minutes","models","qualifies","pairAccuracy")}
        trade = r["trade"]
        compact[n]["trade"] = dict(n=trade["n"], **{m:trade["models"][m]["rmse"]
                                                     for m in ("Depth","Rotation")})
    return json.dumps(compact, separators=(",",":"), allow_nan=False)+"\n"


def evaluate():
    rows = list(csv.DictReader(checked(ARCHIVE, FORECAST_SHA).decode().splitlines()))
    return score(rows)


if __name__ == "__main__":
    if sys.argv[1:] == ["--build"]:
        rows = generate()
        result = score(rows)
        buf = io.StringIO()
        writer = csv.DictWriter(buf,fieldnames=rows[0],lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
        for file, body in ((ARCHIVE,buf.getvalue()),(SUMMARY,snapshot(result))):
            if file.exists() and file.read_text() != body:
                raise ValueError("Refusing to overwrite changed " + file.name)
            if not file.exists():
                file.write_text(body)
    elif len(sys.argv) == 1:
        result = evaluate()
        if SUMMARY.read_text() != snapshot(result):
            raise ValueError("Public summary differs from the archive")
    else:
        sys.exit("Use --build for the full study or no arguments to rescore")
    print(json.dumps(result,allow_nan=False,indent=2))
