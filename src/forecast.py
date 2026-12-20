"""Forecast regular-season basketball contributions independently of market data."""
from collections import defaultdict
from datetime import date, timedelta
from statistics import mean

import numpy as np


MODELS = ("Flat", "Form", "Adjusted", "Paired")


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


def _fit(rows, teams, paired):
    """Weighted ridge with an unpenalized intercept and 12 units of shrinkage."""
    n = len(teams)
    columns = 3 + (n if paired else 2 * n)
    x = np.zeros((len(rows), columns))
    y, weights = np.empty(len(rows)), np.empty(len(rows))
    for i, (team, opp, venue, rest, age, score) in enumerate(rows):
        x[i, :3] = (1, venue, rest)
        x[i, 3 + teams[team]] = 1
        if paired:
            x[i, 3 + teams[opp]] = -1
        else:
            x[i, 3 + n + teams[opp]] = 1
        y[i] = score
        weights[i] = 2 ** (-age / 150)
    penalty = np.eye(columns) * 12
    penalty[0, 0] = 0
    xtw = x.T * weights
    beta = np.linalg.solve(xtw @ x + penalty, xtw @ y)

    def predict(team, opp, venue, rest):
        home = beta[1] * venue + beta[2] * rest
        own = beta[3 + teams[team]]
        other = -beta[3 + teams[opp]] if paired else beta[3 + n + teams[opp]]
        return float(beta[0] + home + own + other)

    return predict


def project(games, start, days):
    """Freeze information at start. Condition only on the schedule in [start, end)."""
    origin = date.fromisoformat(start)
    end = (origin + timedelta(days=days)).isoformat()
    history = defaultdict(list)
    upcoming = defaultdict(list)
    previous = {}
    rows = []
    for game in sorted(games, key=lambda g: g["date"]):
        if game["date"] >= end:
            break
        day = date.fromisoformat(game["date"])
        yesterday = day - timedelta(days=1)
        for role, own, other in (("home", "h", "a"), ("away", "a", "h")):
            team = game[role]
            opponent = game["away" if role == "home" else "home"]
            venue = 0 if game["neutral"] else (1 if role == "home" else -1)
            rest = (previous.get(opponent) == yesterday) - (previous.get(team) == yesterday)
            if game["date"] < start:
                score = sum(contributions(game[own], game[other]).values())
                history[team].append(score)
                rows.append((team, opponent, venue, rest, (origin - day).days, score))
            else:
                upcoming[team].append((game["date"], opponent, venue, rest))
        previous[game["home"]] = previous[game["away"]] = day

    if not history or upcoming.keys() - history.keys():
        raise ValueError("Missing team history")
    teams = {team: i for i, team in enumerate(sorted(history))}
    adjusted = _fit(rows, teams, False)
    paired = _fit(rows, teams, True)
    predictions = {}
    for team in sorted(history):
        fixtures = []
        for day, opp, venue, rest in upcoming[team]:
            fixtures.append({
                "date": day, "opp": opp, "venue": venue, "rest": rest,
                "Flat": 0, "Form": mean(history[team][-20:]),
                "Adjusted": adjusted(team, opp, venue, rest),
                "Paired": paired(team, opp, venue, rest),
            })
        predictions[team] = {
            "games": len(fixtures), "fixtures": fixtures,
            **{name: sum(row[name] for row in fixtures) for name in MODELS},
        }
    return predictions
