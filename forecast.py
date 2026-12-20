"""Forecast regular-season basketball contributions independently of market data."""
from collections import defaultdict
from datetime import date, timedelta
from statistics import mean


def contributions(team, opponent):
    """NBA v1.01, regular games only. See MECHANICS.md for the published rules."""
    for box in (team, opponent):
        for key in ("pts", "ast", "blk", "reb", "stl", "tov"):
            if type(box.get(key)) is not int or box[key] < 0:
                raise ValueError(f"Invalid {key} in team box")
    if team["pts"] == opponent["pts"]:
        raise ValueError("Regular-season games must be final and untied")
    return {
        "Scoring": 2 * (team["pts"] - opponent["pts"]),
        "Assists": team["ast"] - opponent["ast"],
        "Blocks": 3 * (team["blk"] - opponent["blk"]),
        "Rebounds": 2 * (team["reb"] - opponent["reb"]),
        "Steals": 8 * team["stl"],
        "Turnovers": -5 * team["tov"],
        "Result": 50 if team["pts"] > opponent["pts"] else -50,
    }


def project(games, start, days):
    """Freeze information at start. Condition only on the schedule in [start, end)."""
    end = (date.fromisoformat(start) + timedelta(days=days)).isoformat()
    history = defaultdict(list)
    upcoming = defaultdict(list)
    for game in sorted(games, key=lambda g: g["date"]):
        if game["date"] >= end:
            break
        for role, own, other in (("home", "h", "a"), ("away", "a", "h")):
            team = game[role]
            if game["date"] < start:
                history[team].append(sum(contributions(game[own], game[other]).values()))
            else:
                upcoming[team].append(game["date"])

    predictions = {}
    for team in sorted(history):
        count = len(upcoming[team])
        predictions[team] = {
            "games": count, "Flat": 0,
            "Form": count * mean(history[team][-20:]),
        }
    return predictions
