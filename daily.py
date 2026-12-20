"""Collect the 2026–27 schedule, reconcile completed games and issue daily forecasts."""
import csv
import gzip
import hashlib
import json
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.request import urlopen

import numpy as np

import ingest
from forecast import project
from study import bounds, profiles


ROOT = Path(__file__).resolve().parent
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
