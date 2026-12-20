"""Freeze the Rotation fit and private sufficient statistics through December 18."""
import gzip
import json
from collections import defaultdict

import numpy as np

from compare_windows import ROOT, _frozen_inputs
from rotation import History, ordinal, predict, target
from rotation_study import blocks

START = "2026-12-19"


def build():
    # blocks verifies the frozen player and report hashes before yielding training data.
    training = defaultdict(list)
    for _, _, n, x, _, segment in blocks():
        if segment:
            training[n].append((x, np.array([y for g in segment for y in target(g)])))
    weights = {}
    for n, rows in training.items():
        # Rotation is affine. Probe the origin and unit vectors to reuse its exact fit.
        size = rows[0][0]["Rotation"].shape[1]
        probes = np.vstack((np.zeros(size), np.eye(size)))
        y = predict(rows, {"Rotation": probes}, ["Rotation"])["Rotation"]
        weights[n] = np.r_[y[0], y[1:] - y[0]].tolist()

    games, _ = _frozen_inputs()
    boxes = json.loads(gzip.decompress((ROOT / "private/players.json.gz").read_bytes()))
    history = History()
    through = 0
    for g in sorted(games, key=lambda g: g["date"]):
        if g["date"] >= START:
            break
        through += g["season"] == 2026
        history.observe(g, *(boxes[g["date"] + "|" + g[k]] for k in ("home", "away")))
    history.fit(START)
    players = {}
    for pid, (day, totals) in history.totals.items():
        adjusted = totals * 2 ** ((day - ordinal(START)) / 180)
        players[pid] = [history.team[pid], history.rates[pid][-1], *adjusted]
    recent = {code: [[[p, m, starter] for p, (m, starter) in game.items()]
                     for game in queue] for code, queue in history.recent.items()}
    return dict(start=START, games=through, players=players, recent=recent,
                league=history.league.tolist(), weights=weights)


if __name__ == "__main__":
    (ROOT / "private/rotation-seed.json").write_text(
        json.dumps(build(), allow_nan=False, separators=(",", ":")) + "\n")
