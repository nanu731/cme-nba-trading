"""Generate TEAMS.md from the 2026–27 regular-season snapshot."""
import hashlib
import json
from collections import defaultdict
from math import isclose
from pathlib import Path
from statistics import mean, stdev

import numpy as np

from forecast import contributions
from ingest import TEAMS


def collect(games, through):
    teams = defaultdict(list)
    for g in games:
        if g["season"] != 2026 or g["date"] > through:
            continue
        home, away = g["h"], g["a"]
        if home is None or away is None:
            raise ValueError(f"Missing final on {g['date']}")
        left, right = contributions(home, away), contributions(away, home)
        # All differentials and the result cancel in the two-team total.
        net = 8 * (home["stl"] + away["stl"]) - 5 * (home["tov"] + away["tov"])
        if sum(left.values()) + sum(right.values()) != net:
            raise ValueError(f"Game does not balance on {g['date']}")
        teams[g["home"]].append(left)
        teams[g["away"]].append(right)
    if teams.keys() != TEAMS:
        raise ValueError("Expected all 30 teams")
    return teams


def describe(rows):
    moves = [sum(row.values()) for row in rows]
    if len(set(moves)) < 2:
        raise ValueError("Variance shares require at least two distinct changes")
    drivers = {name: [row[name] for row in rows] for name in rows[0]}
    covariance = np.cov([*drivers.values(), moves])
    shares = dict(zip(drivers, covariance[:-1, -1] / covariance[-1, -1]))
    if not isclose(sum(shares.values()), 1.0, rel_tol=1e-12):
        raise ValueError("Component shares do not sum to 100%")
    return dict(n=len(rows), avg=mean(moves), sd=stdev(moves), low=min(moves),
                high=max(moves), shares=shares,
                reversals=sum(row["Result"] * move < 0 for row, move in zip(rows, moves)))


def report(teams, through):
    stats = {team: describe(rows) for team, rows in teams.items()}
    order = sorted(stats, key=lambda team: stats[team]["sd"], reverse=True)
    highest, lowest = order[0], order[-1]
    total = sum(s["n"] for s in stats.values())
    reversed_sign = sum(s["reversals"] for s in stats.values())
    combined = {team: s["shares"]["Result"] + s["shares"]["Scoring"]
                for team, s in stats.items()}
    first, last = max(combined, key=combined.get), min(combined, key=combined.get)
    leading = sum(sorted(shares, key=shares.get, reverse=True)[:2] == ["Result", "Scoring"]
                  for shares in (s["shares"] for s in stats.values()))
    lines = [
        "# What drove game-to-game swings in 2026–27?",
        "",
        f"Through {through} (Eastern), {total // 2} regular-season games produced "
        f"{total} team observations. Each change is the sum of one team’s "
        "[seven game contributions](MECHANICS.md). These estimates exclude milestones, "
        "publication timing and corrections as they arrived. They do not measure "
        "official closing levels, prices or returns.",
        "",
        f"- **Result ranked first and scoring margin second** for {leading} of {len(stats)} "
        f"teams. Their combined share of variance ranged from {combined[last]:.1%} "
        f"for {last} to {combined[first]:.1%} for {first}. "
        f"In {reversed_sign} of {total} observations a win still produced a negative "
        "change or a loss produced a positive one.",
        f"- **{highest} had the widest swings** at {stats[highest]['sd']:.1f} points "
        f"per game by sample standard deviation (SD). {lowest} had the smallest SD "
        f"at {stats[lowest]['sd']:.1f}, with a mean change of {stats[lowest]['avg']:+.1f}. "
        "SD measures spread around a team’s own mean.",
        "",
        "## Teams ranked by game volatility",
        "",
        "The mean, SD and observed extremes are in contribution points. Percentages "
        "are shares of within-team variance. The result adds or subtracts 50 points. "
        "Margin is twice the point differential. Bold marks the largest share among "
        "the five remaining inputs for each team, ranked before rounding.",
        "",
        "| Team | Games | Mean | SD | Low to high | Result | Margin | Assists | Blocks | Rebounds | Steals | Turnovers |",
        "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    others = ("Assists", "Blocks", "Rebounds", "Steals", "Turnovers")
    for team in order:
        s = stats[team]
        shares = s["shares"]
        top = max(others, key=shares.get)
        cells = [team, str(s["n"]), f"{s['avg']:+.1f}", f"{s['sd']:.1f}",
                 f"{s['low']:+} to {s['high']:+}"]
        for name in ("Result", "Scoring", *others):
            value = f"{shares[name]:.1%}"
            cells.append(f"**{value}**" if name == top else value)
        lines.append("| " + " | ".join(cells) + " |")
    lines += [
        "",
        "## How to read the shares",
        "",
        "For each weighted input X and total change Y, the share is "
        "`covariance(X, Y) / variance(Y)` across that team’s games. This allocates "
        "shared variation when inputs move together. A negative share means the input "
        "tended to offset swings. A turnover always costs five points, yet its share "
        "can be positive when the team commits more turnovers in its worse games.",
        "",
        "The [calculation](../src/team_analysis.py) checks that every game balances across "
        "both teams and all seven shares sum to 100% before rounding. Future games "
        "can exceed either observed extreme. Samples are short, teams "
        "share games and opponents differ. These descriptive shares cannot identify "
        "causes or establish forecast accuracy.",
        "",
        "Derived from ESPN schedules and team box scores via "
        "[SportsDataverse](https://github.com/sportsdataverse/sportsdataverse-data) "
        "([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). "
        "[Ingestion](../src/ingest.py) normalizes team codes and reconciles paired boxes "
        "before the game weights are applied.",
    ]
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    manifest = json.loads(Path("private/sources.json").read_text())
    raw = Path("private/games.json").read_bytes()
    if hashlib.sha256(raw).hexdigest() != manifest["games_sha256"]:
        raise ValueError("Games and ingestion manifest disagree")
    cutoff = manifest["through"]
    Path("docs/TEAMS.md").write_text(report(collect(json.loads(raw), cutoff), cutoff))
