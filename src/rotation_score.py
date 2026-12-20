"""Exploratory comparison on the previously inspected basketball study windows."""
from collections import defaultdict
from itertools import product
from math import isfinite
from numbers import Integral, Real

import numpy as np

from compare_windows import _frozen_inputs, league_drift
from forecast import MODELS


STANDALONE = (*MODELS, "Drift", "Rotation", "NoReports", "NoMatchup")


def _checked(rows):
    """Restore frozen date and team order before computing or resampling errors."""
    supplied = {}
    for row in rows:
        key = tuple(row.get(k) for k in ("split", "days", "start", "team"))
        if key in supplied:
            raise ValueError(f"Duplicate window {key}")
        if any(isinstance(row.get(k), bool) or not isinstance(row.get(k), Integral)
               for k in ("days", "actual", "games", "out")) or row["out"] < 0:
            raise ValueError(f"Invalid count or outcome at {key}")
        if any(isinstance(row.get(m), bool) or not isinstance(row.get(m), Real)
               or not isfinite(row[m]) for m in STANDALONE):
            raise ValueError(f"Invalid forecast at {key}")
        supplied[key] = row

    games, groups = _frozen_inputs()
    checked = defaultdict(list)
    for (split, days, start), block in groups.items():
        drift = league_drift(games, start)
        for frozen in block:
            key = (split, days, start, frozen["team"])
            if key not in supplied:
                raise ValueError(f"Missing window {key}")
            row = supplied.pop(key)
            if (any(row[k] != int(frozen[k]) for k in ("actual", "games"))
                    or any(abs(row[m] - float(frozen[m])) > 1e-8 for m in MODELS)
                    or abs(row["Drift"] - drift * row["games"]) > 1e-8):
                raise ValueError(f"Frozen window mismatch at {key}")
            checked[split, days].append(row)
    if supplied:
        raise ValueError(f"Unexpected window {next(iter(supplied))}")
    return checked


def _blend(errors, weights):
    return sum(w * errors[m] for m, w in weights.items())


def _select(validation_errors, models):
    """Minimize validation MSE on the quarter-step simplex, preferring simpler ties."""
    def rank(weights):
        mse = np.mean(_blend(validation_errors, weights) ** 2)
        return mse, sum(w > 0 for w in weights.values()), -weights["Paired"], -weights["Adjusted"]

    grid = (dict(zip(models, (q / 4 for q in quarters)))
            for quarters in product(range(5), repeat=len(models)) if sum(quarters) == 4)
    return min(grid, key=rank)


def _gains(reference, candidate, starts, draws):
    """Inputs are date-level MSEs. Positive gains favor the candidate."""
    def omit_one(mse):
        return np.sqrt((mse.sum() - mse) / (len(starts) - 1))

    def resample(mse):
        return np.sqrt(mse[draws].mean(axis=1))

    daily = np.sqrt(reference) - np.sqrt(candidate)
    omitted = omit_one(reference) - omit_one(candidate)
    sampled = resample(reference) - resample(candidate)
    return dict(gain=float(np.sqrt(reference.mean()) - np.sqrt(candidate.mean())),
                wins=int((daily > 0).sum()), byStart=dict(zip(starts, daily.tolist())),
                minGain=float(omitted.min()), maxGain=float(omitted.max()),
                ci95=np.quantile(sampled, [.025, .975]).tolist())


def _correlation(a, b):
    return float(np.corrcoef(a, b)[0, 1]) if np.ptp(a) and np.ptp(b) else None


def _horizon(validation, test):
    def errors(rows):
        return {m: np.array([r[m] - r["actual"] for r in rows], dtype=float) for m in STANDALONE}

    val = errors(validation)
    team = ("Paired", "Adjusted")
    weights = dict(Team=_select(val, team), Selected=_select(val, (*team, "Rotation")),
                   Half={"Paired": .5, "Rotation": .5})
    err = errors(test)
    for name, blend in weights.items():
        val[name], err[name] = _blend(val, blend), _blend(err, blend)

    active = np.array([r["games"] > 0 for r in test])
    out = np.array([r["out"] > 0 for r in test])
    starts = list(dict.fromkeys(r["start"] for r in test))
    models, blocks = {}, {}
    for name, e in err.items():
        squared = e ** 2
        # _checked guarantees a complete, contiguous 30-team block at each start.
        blocks[name] = squared.reshape(len(starts), -1).mean(axis=1)
        models[name] = dict(
            validation=float(np.sqrt(np.mean(val[name] ** 2))), rmse=float(np.sqrt(squared.mean())),
            mae=float(np.abs(e).mean()), bias=float(e.mean()),
            activeRmse=float(np.sqrt(squared[active].mean())),
            outRmse=float(np.sqrt(squared[out].mean())) if out.any() else None,
            outMae=float(np.abs(e[out]).mean()) if out.any() else None,
            outBias=float(e[out].mean()) if out.any() else None)

    draws = np.random.default_rng(20261220).integers(len(starts), size=(10000, len(starts)))
    references = dict(Selected=(*STANDALONE, "Team"), Half=("Paired", "Team"),
                      Rotation=("Paired", "Team", "NoReports", "NoMatchup"))
    gains = {m: {ref: _gains(blocks[ref], blocks[m], starts, draws) for ref in refs}
             for m, refs in references.items()}
    predictions = {m: np.array([r[m] for r in test]) for m in (*team, "Rotation")}
    return dict(
        n=len(test), validationN=len(validation), blocks=len(starts), activeN=int(active.sum()),
        outN=int(out.sum()), outAppearances=int(sum(r["out"] for r in test)),
        validationOutN=int(sum(r["out"] > 0 for r in validation)),
        validationOutAppearances=int(sum(r["out"] for r in validation)),
        weights=weights, models=models, gains=gains,
        errorCorrelation={m: _correlation(err["Rotation"], err[m]) for m in team},
        forecastCorrelation={m: _correlation(predictions["Rotation"], predictions[m]) for m in team},
        disagreementRms={m: float(np.sqrt(np.mean((predictions["Rotation"] - predictions[m]) ** 2)))
                         for m in team})


def score(rows):
    """Select by horizon on 2024–25 only, then describe 2025–26 on the same frozen universe."""
    groups = _checked(rows)
    return {str(d): _horizon(groups["validation", d], groups["test", d]) for d in (7, 28)}
