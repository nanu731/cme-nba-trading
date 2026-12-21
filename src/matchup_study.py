"""Compare matchup-dependent opening weights with fixed and Market-only openings."""
import argparse
from collections import defaultdict
from math import fsum, isfinite

from blend_study import (INPUT_SHA, INPUTS, PLAYERS, ROOT, WEEKLY_SPLITS, archive, checked,
                         market_opening, matched, render, score, week_omissions)

SUMMARY = ROOT / "web/matchup.json"
PRIOR_LEADERS = {"7": "RotationSplice", "28": "NoMovesSplice"}


def weights(left, right):
    """Both teams share the weights. Reversing the pair negates every gap."""
    gaps = {m: (left[m] - right[m]) / 2 for m in ("Market", *PLAYERS)}
    market = min(1, .5 + abs(gaps["Market"]) / 200)
    agreement = {p: 1 / (1 + abs(gaps[p] - gaps["Market"]) / 100) for p in PLAYERS}
    total = fsum(agreement.values())
    return {"Market": market, **{p: (1 - market) * agreement[p] / total for p in PLAYERS}}


def opening(row):
    forecasts, today = row["forecasts"], row["today"]
    if not all(map(isfinite, forecasts.values())):
        raise ValueError("Nonfinite forecast")
    return {"Market": market_opening(forecasts, today),
            **{p: today[p + "Today"] for p in PLAYERS}}


def forecast_pairs(rows):
    pairs = defaultdict(list)
    for row in rows:
        pairs[row["game_id"], row["start"], row["days"]].append(row)

    examples = {}
    for pair in pairs.values():
        if len(pair) != 2:
            raise ValueError("Expected two team rows per opening game")
        left, right = pair
        if (left["team"] == right["team"] or left["opp"] != right["team"]
                or right["opp"] != left["team"]):
            raise ValueError("Expected reciprocal opponents")
        openers = [opening(row) for row in pair]
        shared = weights(*openers)
        for row, today in zip(pair, openers):
            forecasts = row["forecasts"]
            later = fsum(forecasts[p] - today[p] for p in PLAYERS) / len(PLAYERS)
            forecasts["Matchup"] = later + fsum(shared[m] * today[m] for m in shared)
            forecasts["Fixed"] = later + .75 * today["Market"] + .25 * fsum(
                today[p] for p in PLAYERS) / len(PLAYERS)
            forecasts["EqualSplice"] = later + today["Market"]
        if left["days"] not in examples:
            examples[left["days"]] = dict(start=left["start"], teams=[r["team"] for r in pair],
                                          weights=shared, estimates=[r["forecasts"]["Matchup"] for r in pair])
    return examples


def comparison(sample, eligible):
    report = score(sample, eligible)
    # The original study's bestCombo ranks only its six two-model variants.
    del report["bestCombo"]
    return report


def evaluate():
    source = archive()
    rows = matched(source, checked(INPUTS.read_bytes(), INPUT_SHA))
    examples = forecast_pairs(rows)
    result = {}
    for days, leader in PRIOR_LEADERS.items():
        sample = [r for r in rows if r["days"] == days]
        eligible = [r for r in source if r["days"] == days]
        report = comparison(sample, len(eligible)//2)
        report["example"] = examples[days]
        counts = dict(checks=0, beatLeader=0, beatFixed=0)
        for omitted in week_omissions(sample, eligible):
            models = omitted["models"]
            rmse = models["Matchup"]["rmse"]
            counts["checks"] += 1
            counts["beatLeader"] += rmse < models[leader]["rmse"]
            counts["beatFixed"] += rmse < models["Fixed"]["rmse"]
        report["leaveWeekOut"] = counts
        if days == "7":
            for label, first, last in WEEKLY_SPLITS:
                subset = [r for r in sample if first <= r["start"] <= last]
                count = sum(first <= r["start"] <= last for r in eligible)//2
                report[label] = comparison(subset, count)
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
        raise ValueError("Matchup comparison changed")
    print("Verified matchup and two fixed controls against 28 prior forecasts on both horizons")
