"""Fit the three Market splices and replay their combination using mature labels only."""
import argparse
from datetime import date, timedelta
from fractions import Fraction
from math import fsum, sqrt

from blend_study import INPUT_SHA, INPUTS, ROOT, WEEKLY_SPLITS, archive, checked, matched, render
from forecast_audit import diagnostics
from matchup_study import comparison, forecast_pairs

SUMMARY = ROOT / "web/optimized.json"
PLAYERS = ("Rotation", "Depth", "NoMoves")


def fit(rows):
    """Minimize squared error. Use equal weights for identical inputs, first edge for ties."""
    if not rows:
        raise ValueError("Expected training windows")
    # The pinned splices use only sums and differences of eight-decimal inputs.
    # Integer cross-products keep even collinear designs exact.
    xx = yy = xy = xz = yz = 0
    for row in rows:
        a, b, c = (round(row["forecasts"][p + "Splice"] * 10**8) for p in PLAYERS)
        x, y, z = a - c, b - c, round(row["actual"] * 10**8) - c
        xx += x*x
        yy += y*y
        xy += x*y
        xz += x*z
        yz += y*z
    if xx == yy == 0:
        return dict.fromkeys(PLAYERS, 1/3)

    def edge(numerator, denominator):
        return min(1, max(0, Fraction(numerator, denominator))) if denominator else 0

    # With NoMoves weight 1-u-v, solve each edge (including its endpoints),
    # then check whether the unconstrained optimum lies inside the triangle.
    t = edge(xz-yz-xy+yy, xx+yy-2*xy)
    candidates = [(t, 1-t), (edge(xz, xx), 0), (0, edge(yz, yy))]
    determinant = xx*yy - xy*xy
    if determinant:
        u = Fraction(xz*yy - yz*xy, determinant)
        v = Fraction(yz*xx - xz*xy, determinant)
        if u > 0 and v > 0 and u+v < 1:
            candidates.append((u, v))

    def loss(pair):
        u, v = pair
        return xx*u*u + yy*v*v + 2*(xy*u*v - xz*u - yz*v)  # omit constant z'z

    u, v = min(candidates, key=loss)
    return dict(Rotation=float(u), Depth=float(v), NoMoves=float(1-u-v))


def predict(row, weights):
    return fsum(weights[p] * row["forecasts"][p + "Splice"] for p in PLAYERS)


def metrics(rows, weights):
    errors = [predict(r, weights) - r["actual"] for r in rows]
    return dict(weights=weights, rmse=sqrt(fsum(x*x for x in errors) / len(rows)),
                mae=fsum(map(abs, errors)) / len(rows))


def walk_forward(sample):
    horizons = {r["days"] for r in sample}
    if len(horizons) != 1:
        raise ValueError("Expected one horizon")
    horizon = timedelta(days=int(sample[0]["days"]))
    trained = 0
    for start in sorted({r["start"] for r in sample}):
        cutoff = (date.fromisoformat(start) - horizon).isoformat()
        mature = [r for r in sample if r["start"] <= cutoff]
        weights = fit(mature) if mature else None
        for row in sample:
            if row["start"] == start:
                forecasts = row["forecasts"]
                forecasts["WalkForward"] = predict(row, weights) if weights else forecasts["EqualSplice"]
                trained += bool(weights)
    return trained // 2


def sensitivity(sample, weights):
    first = date.fromisoformat(min(r["start"] for r in sample))
    last = date.fromisoformat(max(r["start"] for r in sample))
    leader = max(weights, key=weights.get)
    checks = (last - first).days + 1 - 7 + 1
    same = 0
    for offset in range(checks):
        left = (first + timedelta(days=offset)).isoformat()
        right = (first + timedelta(days=offset+7)).isoformat()
        other = fit([r for r in sample if not left <= r["start"] < right])
        same += max(other, key=other.get) == leader
    return dict(checks=checks, sameLeader=same)


def evaluate():
    source = archive()
    rows = matched(source, checked(INPUTS.read_bytes(), INPUT_SHA))
    forecast_pairs(rows)
    result = {}
    for days in ("7", "28"):
        sample = [r for r in rows if r["days"] == days]
        eligible = [r for r in source if r["days"] == days]
        trained = walk_forward(sample)
        report = comparison(sample, len(eligible)//2)
        weights = fit(sample)
        report["fit"] = metrics(sample, weights)
        report["fit"]["alias"] = next((p + "Splice" for p in PLAYERS if weights[p] == 1), None)
        report["audit"] = diagnostics(eligible, sample)
        if report["fit"]["alias"] != report["audit"]["frozen"]:
            raise ValueError("Reassess the audit when the optimized rule changes")
        report["trainedGames"] = trained
        report["sensitivity"] = sensitivity(sample, weights)
        if days == "7":
            for label, first, last in WEEKLY_SPLITS:
                subset = [r for r in sample if first <= r["start"] <= last]
                count = sum(first <= r["start"] <= last for r in eligible)//2
                report[label] = comparison(subset, count)
                if label == "november":
                    locked = fit(subset)
                else:
                    report[label]["locked"] = metrics(subset, locked)
        result[days] = report
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="regenerate public summary")
    args = parser.parse_args()
    summary = render(evaluate())
    if args.write:
        SUMMARY.write_text(summary)
    elif SUMMARY.read_text() != summary:
        raise ValueError("Optimized comparison changed")
    print("Verified optimized splices and mature-label replay against 31 prior forecasts")
