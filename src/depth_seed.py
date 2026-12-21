"""Freeze minutes and index fits for the private Worker at Rotation's cutoff."""
import json

import numpy as np

from compare_windows import ROOT, _frozen_inputs
from depth_study import advance, timeline
from ingest import TEAMS
from market_history import _features, _shift, _train, training_inputs
from rotation import predict
from rotation_seed import START

MODELS = ("Depth", "NoMoves")


def build():
    games, _ = _frozen_inputs()
    past = [g for g in games if g["season"] < 2026]
    season = sorted((g for g in games if g["season"] == 2026), key=lambda g: g["date"])
    boxes, reports, changes = training_inputs()
    book, training, minutes = _train(past, boxes, reports, changes, season[0]["date"])
    events = timeline(season, {})
    advance(book, events, next(events), START, boxes)
    book.fit(START)
    weights, fits, reference = {}, {}, {}
    for n, rows in training.items():
        weights[n], fits[n] = {}, {}
        for model in MODELS:
            # Probe the same affine fit as Rotation, including the intercept.
            size = rows[0][0][model].shape[1]
            probes = np.vstack((np.zeros(size), np.eye(size)))
            y = predict(rows, {model: probes}, [model])[model]
            weights[n][model] = np.r_[y[0], y[1:] - y[0]].tolist()
            fits[n][model] = [w.tolist() for w in minutes[n].coef[model]]

        # Local parity check only. Never ship reference predictions to the Worker.
        segment = [g for g in season if START <= g["date"] < _shift(START, n)]
        x, sides, _ = _features(book, segment, {}, START, minutes[n])
        values = predict(rows, x, (*MODELS, "Rotation"))
        reference[n] = {}
        for team in sorted(TEAMS):
            idx = [i for i, side in enumerate(sides) if side["team"] == team]
            today = [i for i in idx if sides[i]["date"] == START]
            reference[n][team] = {m + suffix: float(v[indices].sum()) for m, v in values.items()
                                  for suffix, indices in (("", idx), ("Today", today))}
    return dict(dates={k: list(v) for k, v in book.dates.items()}, since=book.since,
                appearances={k: list(v) for k, v in book.appearances.items()},
                weights=weights, minutes=fits, reference=reference)


if __name__ == "__main__":
    (ROOT / "private/depth-seed.json").write_text(
        json.dumps(build(), allow_nan=False, separators=(",", ":")) + "\n")
