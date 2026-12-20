"""Collect the 2026–27 schedule, reconcile completed games and issue daily forecasts."""
import csv
import gzip
import hashlib
import json
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from statistics import mean
from math import sqrt
from urllib.request import urlopen

import numpy as np

import ingest
import forward
from compare_windows import league_drift
from forecast import project
from study import bounds, profiles


ROOT = Path(__file__).resolve().parents[1]
SEASON = 2026
FILES = {"nba_schedule_2027.csv":"espn_nba_schedules",
         "team_box_2027.csv":"espn_nba_team_boxscores"}
SUPPLEMENT = {"play_by_play_2027.rds":"espn_nba_pbp",
              "nba_play_by_play_2027.rds":"nba_stats_pbp",
              "injury_report_2027.rds":"nba_stats_injury_report"}
SUMMARY = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event="


def bridge(row, summary):
    """Convert a final game summary into the same two rows the archive parser checks."""
    header = summary["header"]
    match, = header["competitions"]
    status = match["status"]["type"]
    if (header["id"] != row["game_id"] or match["id"] != row["game_id"]
            or str(header["season"]["year"]) != row["season"] or header["season"]["type"] != 2
            or status["completed"] is not True or status["name"] != "STATUS_FINAL"
            or match["neutralSite"] != (row["neutral_site"] == "true")
            or match["date"] != row["date"]):
        raise ValueError("Unmatched game, changed tip or incomplete final")
    final = dict(row, status_type_name="STATUS_FINAL", status_type_completed="true")
    last = summary["plays"][-1]
    if last["type"]["text"] != "End Game":
        raise ValueError("Missing end of game")
    for side in ("home", "away"):
        competitor, = [c for c in match["competitors"] if c["homeAway"] == side]
        if (competitor["team"]["abbreviation"] != row[side+"_abbreviation"]
                or str(last[side+"Score"]) != competitor["score"]):
            raise ValueError("Scoreboard and play log disagree")
        final[side+"_score"] = competitor["score"]

    boxes = []
    for entry in summary["boxscore"]["teams"]:
        side = entry["homeAway"]
        stats = {s["name"]: s["displayValue"] for s in entry["statistics"]}
        if len(stats) != len(entry["statistics"]):
            raise ValueError("Duplicate statistic in team box")
        if entry["team"]["abbreviation"] != row[side+"_abbreviation"]:
            raise ValueError("Box is for the wrong team")
        boxes.append(dict(
            game_id=row["game_id"], game_date=row["game_date"], season=row["season"],
            season_type=row["season_type"], team_home_away=side,
            team_abbreviation=entry["team"]["abbreviation"], team_score=final[side+"_score"],
            assists=stats["assists"], blocks=stats["blocks"], steals=stats["steals"],
            offensive_rebounds=stats["offensiveRebounds"], defensive_rebounds=stats["defensiveRebounds"],
            total_rebounds=stats["totalRebounds"], turnovers=stats["turnovers"],
            total_turnovers=stats["totalTurnovers"], team_turnovers=stats["teamTurnovers"],
            field_goals_made=stats["fieldGoalsMade-fieldGoalsAttempted"].split("-")[0],
            free_throws_made=stats["freeThrowsMade-freeThrowsAttempted"].split("-")[0],
            three_point_field_goals_made=stats["threePointFieldGoalsMade-threePointFieldGoalsAttempted"].split("-")[0]))
    ingest.normalize([final], boxes, through=row["game_date"])
    return final, boxes


def freeze(path, value):
    """First complete issue wins, including when two jobs run at once."""
    import os
    from tempfile import NamedTemporaryFile
    raw = (json.dumps(value, allow_nan=False, separators=(",", ":"))+"\n").encode()
    path.parent.mkdir(exist_ok=True, parents=True)
    with NamedTemporaryFile(dir=path.parent) as f:
        f.write(raw)
        f.flush()
        os.fsync(f.fileno())
        try:
            os.link(f.name, path)
        except FileExistsError:
            return False
    return True


def previous_seasons():
    raw = gzip.decompress((ROOT/"data/basketball.json.gz").read_bytes())
    if hashlib.sha256(raw).hexdigest() != json.loads((ROOT/"data/sources.json").read_text())["games_sha256"]:
        raise ValueError("Frozen basketball input changed")
    return [row for row in json.loads(raw) if row["season"] < SEASON]


def origin(now):
    if now.tzinfo is None:
        raise ValueError("Timezone required")
    return now.astimezone(ingest.EASTERN).date()


def plan(games, now):
    start = origin(now)
    day = start.isoformat()
    season = [g for g in games if g["season"] == SEASON]
    appearances = [(g["date"], g[role]) for g in season for role in ("home","away")]
    if (len(set(appearances)) != len(appearances) or
            Counter(t for _,t in appearances) != Counter({code:82 for code in ingest.TEAMS})):
        raise ValueError("Schedule coverage mismatch")
    if any((g["date"] < day) != (g[k] is not None) for g in games for k in ("h","a")):
        raise ValueError("Missing earlier final or result from forecast window")
    last = max(g["date"] for g in season)
    if day > last:
        raise ValueError("Regular season ended")
    teams = profiles(season, SEASON)
    if set(teams) != ingest.TEAMS:
        raise ValueError("Missing team history")
    with (ROOT/"data/windows.csv").open() as handle:
        validation = [r for r in csv.DictReader(handle) if r["split"]=="validation"]
    drift = league_drift(games, day)
    for n in (7,28):
        residuals = [(int(r["actual"])-float(r["Paired"])) / np.sqrt(int(r["games"]))
                     for r in validation if int(r["days"])==n and int(r["games"])]
        quantiles = np.quantile(residuals,[0.1,0.9])
        forecasts = project(games,day,n)
        for team in teams:
            p = forecasts[team]
            low, high = bounds(p["Paired"],p["games"],quantiles)
            fixtures = [dict(date=f["date"],opp=f["opp"],venue=f["venue"],
                             rest=f["rest"],change=f["Paired"]) for f in p["fixtures"]]
            if n==7 and fixtures and fixtures[0]["date"]==day:
                first=p["fixtures"][0]
                fixtures[0]["benchmarks"]=dict(Drift=drift,Form=first["Form"],Adjusted=first["Adjusted"])
            teams[team][str(n)] = dict(estimate=p["Paired"],low=float(low),high=float(high),
                                       benchmarks=dict(Drift=drift*p["games"],Form=p["Form"],
                                                       Adjusted=p["Adjusted"]),
                                       fixtures=fixtures,games=len(fixtures))
    return dict(issuedUtc=now.astimezone(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00","Z"),
                start=day, through=(start-timedelta(days=1)).isoformat(), model="Paired",
                lastRegularGame=last, seasonGames=sum(g["h"] is not None for g in season),
                teams=list(teams.values()))


def score_games(issued, games):
    """Compare each active team to its own pregame call once, on the issue date."""
    expected = {t["code"]:f for t in issued["teams"] for f in t["7"].get("fixtures",[])
                if f["date"]==issued["start"]}
    rows = {}
    for g in games:
        if g["h"] is None or g["a"] is None:
            raise ValueError("Incomplete final boxes")
        for side,other in (("home","away"),("away","home")):
            code = g[side]
            f = expected.get(code)
            if not f or f["opp"]!=g[other] or code in rows:
                raise ValueError("Unmatched game-day forecast")
            parts = forward.contributions(g[side[0]],g[other[0]])
            predictions = dict(Flat=0,Paired=f["change"],**f.get("benchmarks",{}))
            rows[code]=dict(opp=f["opp"],estimates=predictions,parts=parts,actual=sum(parts.values()))
    if rows.keys()!=expected.keys():
        raise ValueError("Missing game-day outcome")
    scores = dict(start=issued["start"],days=1,activeTeams=len(rows),teams=rows,mae=None,rmse=None)
    if rows:
        models = {"Flat","Paired"}
        if any("benchmarks" in t["7"] for t in issued["teams"]):
            models.update({"Drift","Form","Adjusted"})
        if any(set(row["estimates"])!=models for row in rows.values()):
            raise ValueError("Partial game-day baselines")
        scores.update(mae={},rmse={})
        for model in sorted(models):
            errors=[row["estimates"][model]-row["actual"] for row in rows.values()]
            scores["mae"][model]=mean(map(abs,errors))
            scores["rmse"][model]=sqrt(mean(e*e for e in errors))
    return scores


def score_window(issued, original, observed, days, today):
    start = date.fromisoformat(issued["start"])
    end = start + timedelta(days=days)
    if (days not in (1,*forward.DAYS) or today < end
            or end > date.fromisoformat(issued["lastRegularGame"]) + timedelta(days=1)):
        raise ValueError("Require a complete, closed regular-season window")

    def slate(games):
        return sorted((g["date"], g["home"], g["away"], g["neutral"]) for g in games
                      if issued["through"] <= g["date"] < end.isoformat())

    if issued["through"] != (start-timedelta(days=1)).isoformat() or slate(original) != slate(observed):
        raise ValueError("Changed schedule including prior rest day")
    games = [g for g in observed if issued["start"] <= g["date"] < end.isoformat()]
    if days==1:
        return score_games(issued,games)
    counts = Counter(g[side] for g in games for side in ("home", "away"))
    estimates = {t["code"]: {k:t[str(days)][k] for k in ("estimate","low","high","games")}
                 for t in issued["teams"]}
    if (set(estimates) != ingest.TEAMS or len(issued["teams"]) != len(ingest.TEAMS)
            or any(row["games"] != counts[code] for code,row in estimates.items())):
        raise ValueError("Forecast team or game counts differ")
    result = forward.metrics(estimates, games)
    rows = result["teams"].values()
    active = [r for r in rows if r["games"]]
    # The first release had no sealed competitors. Never reconstruct them after tip.
    benchmarks = {t["code"]:t[str(days)].get("benchmarks") for t in issued["teams"]}
    baseline = None
    if any(b is not None for b in benchmarks.values()):
        if any(not isinstance(b,dict) or set(b)!={"Drift","Form","Adjusted"}
               or not all(np.isfinite(v) for v in b.values()) for b in benchmarks.values()):
            raise ValueError("Incomplete forecast benchmarks")
        for code, row in result["teams"].items():
            row["benchmarks"] = benchmarks[code]
        baseline = {name:sqrt(mean((r["benchmarks"][name]-r["actual"])**2 for r in rows))
                    for name in ("Drift","Form","Adjusted")}
    # Central 80% interval score. Penalize misses by 2 / (1 - .8) = 10.
    def interval_score(r):
        return r["high"]-r["low"] + 10*max(0,r["low"]-r["actual"],r["actual"]-r["high"])

    return dict(start=issued["start"], days=days, endExclusive=end.isoformat(), **result,
                benchmarkRmse=baseline,
                activeWidth=mean(r["high"]-r["low"] for r in active) if active else None,
                activeIntervalScore=mean(interval_score(r) for r in active) if active else None,
                flatRmse=sqrt(mean(r["actual"]**2 for r in rows)), activeTeams=len(active),
                activeCoverage=mean(r["low"] <= r["actual"] <= r["high"] for r in active)
                if active else None)


def download(url, path):
    """Only publicly documented basketball archives and schedule-identified finals."""
    with urlopen(url, timeout=40) as response:
        raw = response.read()
    if not raw or raw.lstrip().startswith(b"<"):
        raise ValueError("Invalid feed response for "+path.name)
    path.write_bytes(raw)


def csv_rows(path):
    with path.open(encoding="utf-8-sig", newline="") as handle:
        return list(csv.DictReader(handle))


def collect(folder, now, *, fetch=True):
    """Fetch one dated snapshot. Only recent missing finals can use the live path."""
    folder.mkdir(parents=True, exist_ok=True)
    if fetch:
        for name, tag in FILES.items():
            download(ingest.RELEASES+tag+"/"+name, folder/name)
    schedule = csv_rows(folder/"nba_schedule_2027.csv")
    boxes = csv_rows(folder/"team_box_2027.csv")
    start = origin(now)
    through = (start-timedelta(days=1)).isoformat()
    count = Counter(r["game_id"] for r in boxes)
    patches = []
    for i, row in enumerate(schedule):
        gid = row["game_id"]
        if (row["season_type"] != "2" or row["status_type_name"]=="STATUS_POSTPONED"
                or "Championship" in row["notes_headline"] or "All-Star" in row["notes_headline"]):
            continue
        if row["game_date"] == start.isoformat():
            if (row["status_type_name"] != "STATUS_SCHEDULED" or
                    datetime.fromisoformat(row["date"].replace("Z","+00:00")) <= now):
                raise ValueError("First tip has passed. Skip the late forecast.")
        if row["game_date"] > through or (row["status_type_name"]=="STATUS_FINAL" and count[gid]==2):
            continue
        if not gid.isdecimal() or (start-date.fromisoformat(row["game_date"])).days>3:
            raise ValueError("Missing historical game "+gid)
        path = folder/("summary_"+gid+".json")
        if fetch:
            download(SUMMARY+gid, path)
        schedule[i], additions = bridge(row, json.loads(path.read_bytes()))
        boxes = [b for b in boxes if b["game_id"] != gid] + additions
        patches.append(gid)
    season = ingest.normalize(schedule,boxes,through=through)
    return season, patches


def public_snapshot(issued, report):
    # Public fields are limited to basketball forecasts and missing-data counts.
    # Never copy provider records, levels, returns or the private journal.
    view = {k:issued[k] for k in ["issuedUtc","start","through","seasonGames","model","lastRegularGame"]}
    view["teams"] = [{"code":t["code"], **{
        n:{k:t[n][k] for k in ["estimate","low","high","games"]}
        for n in ("7","28")}} for t in issued["teams"]]
    for public, original in zip(view["teams"],issued["teams"]):
        public["28"]["fixtures"] = [
            {k:f[k] for k in ("date","opp","venue","change")}
            for f in original["28"].get("fixtures",[])]
        for n in ("7","28"):
            if "benchmarks" in original[n]:
                public[n]["benchmarks"] = {k:original[n]["benchmarks"][k]
                                            for k in ("Drift","Form","Adjusted")}
    view["paper"] = {k:report[k] for k in ["skipped","decisions","scored"]}
    view["paper"]["reason"] = ("no_entitlement" if report["reasons"].get("no_entitlement")==30
                              else "private_inputs")
    return view
