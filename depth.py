"""Project minutes from a roster frozen at issue, without future appearances."""
from collections import defaultdict, deque

import numpy as np

from rotation import History, LOAD, capped_minutes, ordinal

LEARNED = ("Depth", "NoMoves", "NoHealth")


class Book(History):
    """Keep observed affiliations separate from transactions for the control fit."""

    def __init__(self):
        super().__init__()
        self.owner = {}
        self.since = {}
        self.traded = {}
        self.appearances = defaultdict(lambda: deque(maxlen=14))
        self.dates = defaultdict(lambda: deque(maxlen=14))

    def move(self, date, pid, team, kind):
        day = ordinal(date)
        previous = self.owner.get(pid)
        if kind == "trade":
            for code in (team, previous):
                if code:
                    self.traded[code] = day
        if previous != team or kind == "opening":
            self.since[pid] = day
        self.owner[pid] = team

    def observe(self, g, home, away):
        super().observe(g, home, away)
        for code in (g["home"], g["away"]):
            self.dates[code].append(ordinal(g["date"]))
            for pid, (minutes, starter) in self.recent[code][-1].items():
                self.move(g["date"], pid, code, "box")
                if minutes:
                    self.appearances[pid].append((minutes, starter))

    def pool(self, code, moves=True):
        owner = self.owner if moves else self.team
        players = {p for game in self.recent[code] for p in game if owner.get(p) == code}
        if moves:
            # Include arrivals before their first appearance. Retire unobserved signings
            # once the team has played a full role history since the move.
            oldest = self.dates[code][0] if len(self.dates[code]) == 14 else 0
            players.update(p for p,t in owner.items() if t == code and self.since[p] >= oldest)
        return sorted(players)

    def production(self, code, rotation):
        # A newcomer without a prior NBA box gets league rates and neutral impact.
        for pid in rotation:
            if pid not in self.rates:
                self.rates[pid] = np.r_[self.league[1:] / self.league[0], 0., 0.]
        return super().production(code, rotation)


def role(history, code, pid, moves):
    """Recent starts, playing time, missed games and role before switching clubs."""
    since = history.since[pid] if moves else 0
    recent = [g.get(pid, (0., 0)) for d, g in zip(history.dates[code], history.recent[code])
              if d >= since]
    past = history.appearances.get(pid)
    active = list(past) if past else [(8., 0)]
    # Use former minutes as a shrinking prior as evidence at the new club comes in.
    already_seen = sum(m > 0 for m, _ in recent)
    older = active[:-already_seen] if already_seen else active
    prior = older[-(14-len(recent)):] if len(recent) < 14 else []
    rows = (prior + recent)[::-1]
    w = [2 ** (-i/5) for i in range(len(rows))]
    norm = sum(w)
    avg = sum(v*m for v,(m,_) in zip(w, rows))/norm
    starts = sum(v*s for v,(_,s) in zip(w, rows))/norm
    played = sum(v for v,(m,_) in zip(w, rows) if m > 0)/norm
    last = rows[0]
    streak = next((i for i,(m,_) in enumerate(rows) if m),len(rows))
    return (avg, starts, played, last[0], last[1], streak, sum(m for m,_ in active)/len(active),
            sum(m for m,_ in rows[:3])/min(3,len(rows)), len(recent)/14, float(not past))


def availability(reports, start):
    """Latest disclosed status in the preceding two weeks. Never look beyond issue."""
    day = ordinal(start)
    latest = {}
    for (issue, game, team, _), report in reports.items():
        if issue > start or game > start or day-ordinal(game) > 14:
            continue
        for pid, status in report.statuses.items():
            key = team, pid
            item = (ordinal(game), report.reported, status)
            if key not in latest or item > latest[key]:
                latest[key] = item
    return latest


def predictors(r, lead, status, prior, last_played):
    avg, starter, share, last, started, missed, active, short, tenure, rookie = r
    distance = lead/28
    # A past injury can alter participation estimates. Only the game's own report
    # can exclude a player. A later appearance clears the earlier injury indicator.
    previous = 0.
    if prior and prior[0] > last_played:
        previous = (1-LOAD[prior[2]]) * 2 ** (-(lead + prior[3])/7)
    level = active/36
    absent = 1 - LOAD.get(status, 1.)
    return [1., avg/36, starter, share, last/36, started, missed/14, level,
            short/36, tenure, rookie, float(missed == 0), float(missed > 3),
            starter*share, level*share, level*started, last/36*starter,
            level*(1-tenure), distance, distance*share, distance*last/36,
            distance*level, distance*missed/14, previous, previous*level,
            absent, absent*level, float(status == "Available")]


class Minutes:
    """Two ridge fits per variant, updated only between complete forecast periods."""
    def __init__(self):
        self.stats = {}
        self.coef = {}
        self.pending = defaultdict(list)

    def forecast(self, model, x, fallback):
        self.pending[model].append(x)
        if model not in self.coef:
            return fallback
        play, duration = self.coef[model]
        probability = np.clip(x @ play, 0, 1)
        conditional = np.clip(x @ duration, 0, 48)
        return probability * conditional

    def close(self, outcomes):
        for model, xs in self.pending.items():
            x = np.vstack(xs)
            y = np.concatenate(outcomes[model])
            if len(y) != len(x):
                raise ValueError("Minute targets do not match forecast pool")
            played = y > 0
            fits = []
            for label, a, b in (("play", x, played.astype(float)), ("duration", x[played], y[played])):
                key = model, label
                if key not in self.stats:
                    penalty = np.eye(x.shape[1]) * 25
                    penalty[0,0] = 0
                    self.stats[key] = penalty, np.zeros(x.shape[1])
                gram, rhs = self.stats[key]
                gram += a.T @ a
                rhs += a.T @ b
                fits.append(np.linalg.solve(gram, rhs))
            self.coef[model] = fits
        self.pending.clear()


def allocate(ids, weights):
    minutes = capped_minutes(weights)
    if minutes is None:
        raise ValueError("Insufficient rotation for a full game")
    return {p:float(m) for p,m in zip(ids, minutes) if m > 0}


def pools(h, team):
    return {moves: {p: role(h,team,p,moves) for p in h.pool(team,moves)} for moves in (True,False)}


def allocations(h, team, other, start, day, reports, recent, minutes, roles=None):
    pools_by_move = roles if roles is not None else pools(h, team)
    report = reports.get((start, day, team, other))
    statuses = report.statuses if report else {}
    result = {"Rotation":h.rotation(team,statuses)}
    lead = ordinal(day)-ordinal(start)
    for model in LEARNED:
        squad = pools_by_move[model != "NoMoves"]
        health = model != "NoHealth"
        base, x, ruled_out = [], [], []
        for pid, r in squad.items():
            status = statuses.get(pid) if health else None
            seen = recent.get((team,pid)) if health else None
            prior = (*seen, ordinal(start)-seen[0]) if seen else None
            x.append(predictors(r,lead,status,prior,h.totals.get(pid,(0,))[0]))
            base.append((r[0]+4*r[1]) * LOAD.get(status,1.))
            ruled_out.append(status == "Out")
        base = np.asarray(base)
        if model == "Depth":
            result["Roster"] = allocate(squad,base)
        weights = minutes.forecast(model, np.asarray(x), base)
        result[model] = allocate(squad,np.where(ruled_out,0.,weights))
    return result


def loss(predicted, actual):
    """Misallocated regulation minutes and subset assigned to nonparticipants."""
    factor = 240/sum(actual.values())
    error = sum(abs(predicted.get(p,0)-actual.get(p,0)*factor)
                for p in predicted.keys() | actual.keys())/2
    return error, sum(m for p,m in predicted.items() if p not in actual)
