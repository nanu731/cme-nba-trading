"""Pregame player rotations for NBA index points. No team-model scores enter this fit."""
from collections import defaultdict, deque
from dataclasses import dataclass
from datetime import date, datetime, timedelta

import numpy as np

from forecast import contributions
from ingest import TEAMS

# Scenario multipliers on prior minutes, not empirical probabilities of playing.
LOAD = {"Out": 0., "Doubtful": .15, "Questionable": .50, "Probable": .90, "Available": 1.}
VARIANTS = ("Rotation", "NoReports", "NoMatchup")


@dataclass
class Report:
    reported: str
    statuses: dict
    unsubmitted: bool = False


def read_reports(rows):
    """Require one already-selected edition per (issue, game, team, opponent)."""
    reports = {}
    for r in rows:
        start, day, team, opp, stamp = (r[k] for k in ("start", "date", "team", "opp", "reported"))
        lead = (date.fromisoformat(day) - date.fromisoformat(start)).days
        if not 0 <= lead <= 2 or team == opp or {team, opp} - TEAMS:
            raise ValueError("Invalid injury game")
        printed = datetime.strptime(stamp, "%Y-%m-%dT%H:%M")
        if printed.strftime("%Y-%m-%dT%H:%M") != stamp or stamp > start + "T10:00":
            raise ValueError("Injury edition exceeds the forecast cutoff")
        match = start, day, team, opp
        report = reports.setdefault(match, Report(stamp, {}))
        if report.reported != stamp:
            raise ValueError("Mixed editions for one team and game")
        status = r["status"]
        if report.unsubmitted or (status == "Unsubmitted" and report.statuses):
            raise ValueError("Conflicting report submission")
        if not r["id"] and status in ("Unknown", "Unsubmitted"):
            report.unsubmitted = status == "Unsubmitted"
            continue
        pid = int(r["id"])
        if pid <= 0 or pid in report.statuses or status not in LOAD:
            raise ValueError("Invalid or conflicting player status")
        report.statuses[pid] = status
    return reports


def capped_minutes(weight):
    """Redistribute the remaining minutes in proportion to uncapped weights."""
    if np.count_nonzero(weight > 0) < 5:
        return None
    active = weight > 0
    result = np.zeros_like(weight, dtype=float)
    while active.any():
        result[active] = (240 - result[~active].sum()) * weight[active] / weight[active].sum()
        capped = active & (result > 48)
        if not capped.any():
            break
        result[capped] = 48
        active[capped] = False
    return result


def target(g):
    return tuple(sum(contributions(g[a], g[b]).values()) for a, b in (("h", "a"), ("a", "h")))


def ordinal(day):
    return date.fromisoformat(day).toordinal()


class History:
    """Update only after a game date has passed. Person IDs follow players after trades."""

    def __init__(self):
        self.team = {}
        self.recent = defaultdict(lambda: deque(maxlen=14))
        self.last = {}
        self.totals = {}
        self.league = np.zeros(11)
        self.index = {}
        self.gram = np.zeros((0, 0))
        self.rhs = np.zeros(0)
        self.bad_pm = 0

    def observe(self, g, home, away):
        day = ordinal(g["date"])
        exposure = {}
        # Each minute is a fraction of one regulation slot, normalized for overtime.
        for side, players, direction in (("home", home, 1), ("away", away, -1)):
            code = g[side]
            total = sum(r[1] for r in players)
            if total <= 0 or len({r[0] for r in players}) != len(players):
                raise ValueError("Missing or duplicate participants")
            pm_ok = sum(r[-1] for r in players) == 5 * direction * (g["h"]["pts"] - g["a"]["pts"])
            self.bad_pm += int(not pm_ok)
            lineup = {}
            for pid, minutes, starter, *stats in players:
                if pid in exposure:
                    raise ValueError("Player on both sides")
                self.team[pid] = code
                self.index.setdefault(pid, len(self.index))
                # Rate history decays across offseasons. Drop only a disputed plus-minus field.
                old = self.totals.get(pid)
                record = np.array([minutes, *stats[:-1], minutes if pm_ok else 0, stats[-1] if pm_ok else 0], float)
                self.league += record[:11]
                if old is not None:
                    record += old[1] * 2 ** ((old[0]-day)/180)
                self.totals[pid] = day, record
                normalized = 240 * minutes / total
                lineup[pid] = normalized, starter
                exposure[pid] = direction * normalized / 48
            self.recent[code].append(lineup)
            self.last[code] = day
        # A game-level ridge estimate uses realized rotation shares only as past
        # training exposures. This is not possession-level adjusted plus-minus.
        if len(self.index) > len(self.rhs):
            self.gram = np.pad(self.gram, ((0, 128), (0, 128)))
            self.rhs = np.pad(self.rhs, (0, 128))
        idx = [self.index[p] for p in exposure]
        x = np.array(list(exposure.values()))
        a, b = target(g)
        weight = self.weight(day)
        self.gram[np.ix_(idx, idx)] += weight * np.outer(x, x)
        self.rhs[idx] += weight * x * ((a - b) / 2)

    @staticmethod
    def weight(day):
        # A fixed reference lets the sufficient statistics be accumulated once.
        return 2 ** ((day - date(2024, 1, 1).toordinal()) / 210)

    def fit(self, start):
        n = len(self.index)
        if not n:
            raise ValueError("Missing player history")
        matrix = self.gram[:n, :n].copy()
        matrix.flat[::n+1] += 65 * self.weight(ordinal(start))
        self.effects = np.linalg.solve(matrix, self.rhs[:n])
        self.rates = {}
        league = self.league[1:] / self.league[0]
        for pid, (day, totals) in self.totals.items():
            v = totals * 2 ** ((day-ordinal(start))/180)
            box = (v[1:11] + 300 * league) / (v[0] + 300)
            self.rates[pid] = np.r_[box, v[12] / (v[11] + 600), self.effects[self.index[pid]] / 48]

    def rotation(self, code, statuses):
        weights = defaultdict(float)
        for lag, game in enumerate(reversed(self.recent[code])):
            for pid, (minutes, starter) in game.items():
                if minutes > 0 and self.team[pid] == code:
                    weights[pid] += 2 ** (-lag/5) * (minutes + 4 * starter)
        raw = np.array([w * LOAD.get(statuses.get(pid), 1.) for pid, w in weights.items()])
        projected = capped_minutes(raw)
        if projected is None:
            return {}
        return {p: m for p, m in zip(weights, projected) if m > 0}

    def continuity(self, code, rotation):
        """Fraction of the projected top five's ten pairs that started together, per past game."""
        five = sorted(rotation, key=rotation.get, reverse=True)[:5]
        pairs = 0
        for game in self.recent[code]:
            overlap = sum(game[p][1] for p in five if p in game)
            pairs += overlap * (overlap - 1) // 2
        return pairs / (10 * len(self.recent[code])) if five else 0.

    def production(self, code, rotation):
        if not rotation:
            # An empty roster receives league rates and zero individual advantage.
            return np.r_[240 * self.league[1:] / self.league[0], 0., 0., 0.]
        rates = sum((m * self.rates[p] for p, m in rotation.items()), start=np.zeros(12))
        return np.r_[rates, self.continuity(code, rotation)]


def matchup(own, opp, venue, rest):
    """Per-side production, then cross-products of opposing rotation tendencies."""
    pts, fga, fta, three, orb, drb, ast, stl, blk, tov = own[:10]
    attack = pts - 1.1*fga - .88*fta
    core = np.r_[venue, rest, own, opp, attack, opp[0]-1.1*opp[1]-.88*opp[2]]
    cross = [(stl-8)*(opp[9]-14), (tov-14)*(opp[7]-8),
             (orb-11)*(opp[5]-33), (drb-33)*(opp[4]-11),
             (fga-three-52)*(opp[8]-5), (blk-5)*(opp[1]-opp[3]-52)]
    return core, np.r_[core, cross]


def window(history, schedule, reports, start):
    last = history.last.copy()
    no_report = {}
    rows = {k: [] for k in VARIANTS}
    audit = []
    for g in schedule:
        day, home, away = g["date"], g["home"], g["away"]
        yesterday = ordinal(day) - 1
        rest = int(last.get(away) == yesterday) - int(last.get(home) == yesterday)
        last[home] = last[away] = yesterday + 1
        venue = int(not g["neutral"])
        teams = [(home, away), (away, home)]
        base, full = [], []
        for team, other in teams:
            if team not in no_report:
                prior = history.rotation(team, {})
                no_report[team] = prior, history.production(team, prior)
            prior, production = no_report[team]
            report = reports.get((start, day, team, other))
            statuses = report.statuses if report else {}
            affected = {p for p in prior if LOAD.get(statuses.get(p), 1.) < 1}
            revised = history.rotation(team, statuses) if affected else prior
            base.append(production)
            full.append(history.production(team, revised) if affected else production)
            audit.append(dict(team=team, date=day, opp=other, out=len(affected),
                              reported=bool(statuses), fallback=not revised,
                              minutes=sum(prior[p]-revised.get(p, 0) for p in affected)))
        for i, sign in enumerate((1, -1)):
            setting = sign * venue, sign * rest
            core, features = matchup(full[i], full[1-i], *setting)
            rows["Rotation"].append(features)
            rows["NoMatchup"].append(core)
            rows["NoReports"].append(matchup(base[i], base[1-i], *setting)[1])
    return {k: np.asarray(v) for k, v in rows.items()}, audit


def features(games, boxes, reports, origins):
    """Advance to the next origin once. Future dates expose only schedule fields."""
    history = History()
    games = sorted(games, key=lambda g: g["date"])
    cursor = 0
    fitted = None
    for start, days in sorted(origins):
        while cursor < len(games) and games[cursor]["date"] < start:
            g = games[cursor]
            history.observe(g, boxes[g["date"]+"|"+g["home"]], boxes[g["date"]+"|"+g["away"]])
            cursor += 1
        if start != fitted:
            history.fit(start)
            fitted = start
        end = (date.fromisoformat(start) + timedelta(days=days)).isoformat()
        segment = []
        for j in range(cursor, len(games)):
            if games[j]["date"] >= end:
                break
            segment.append(games[j])
        x, audit = window(history, segment, reports, start)
        yield start, days, x, audit, segment


def predict(training, future, variants=VARIANTS):
    """Fit each variant on its own earlier pregame features, using both game sides."""
    result = {}
    y = np.concatenate([v for _, v in training])
    for name in variants:
        x = np.vstack([m[name] for m, _ in training])
        center, scale = x.mean(axis=0), x.std(axis=0)
        scale[scale < 1e-9] = 1
        z = (x-center)/scale
        beta = np.linalg.solve(z.T @ z + 250*np.eye(x.shape[1]), z.T @ (y-y.mean()))
        result[name] = y.mean() + ((future[name]-center)/scale) @ beta
    return result
