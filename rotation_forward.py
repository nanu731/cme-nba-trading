"""Seal one independent player forecast against the Dec 21 Paired schedule."""
import json
from collections import defaultdict
from datetime import datetime, timezone

import numpy as np

from compare_windows import ROOT
from forward import DAYS, FROZEN_SHA256, read_freeze
from ingest import EASTERN, TEAMS
from rotation import predict, target
from rotation_study import blocks

PATH = ROOT / "web/rotation-forward.json"


def build():
    control = read_freeze()
    start, origin = control["start"], control["fitOrigin"]
    training = defaultdict(list)
    for split, day, days, x, audit, segment in blocks([(origin, 30)]):
        if split == "forward":
            break
        if segment:
            training[days].append((x, np.array([v for g in segment for v in target(g)])))
    if (day != origin or any(g["h"] is not None or g["a"] is not None for g in segment)
            or any(r["fallback"] or r["reported"] for r in audit if r["date"] >= start)):
        raise ValueError("Unexpected data in the prospective games")
    windows = {}
    for n in DAYS:
        # The first two days matter for rest only. Use the original schedule for both models.
        end = control["windows"][str(n)]["endExclusive"]
        prediction = predict(training[n], x)["Rotation"]
        teams = {}
        for team in sorted(TEAMS):
            idx = [i for i, row in enumerate(audit) if row["team"] == team and start <= row["date"] < end]
            if len(idx) != control["windows"][str(n)]["teams"][team]["games"]:
                raise ValueError("Schedule mismatch")
            teams[team] = dict(games=len(idx), estimate=round(float(prediction[idx].sum()), 6))
        windows[str(n)] = dict(endExclusive=end, teams=teams)
    return dict(model="Rotation", pairedHash=FROZEN_SHA256, through=control["through"],
                start=start, windows=windows)


if __name__ == "__main__":
    result = build()
    if PATH.exists():
        saved = json.loads(PATH.read_bytes())
        timestamp = saved.pop("issuedUtc")
        if result != saved or datetime.fromisoformat(timestamp).astimezone(EASTERN).date().isoformat() >= result["start"]:
            raise ValueError("Rotation differs from original issuance")
        print("Verified the original 60 Rotation predictions")
    else:
        now = datetime.now(timezone.utc)
        if now.astimezone(EASTERN).date().isoformat() >= result["start"]:
            raise ValueError("Cannot issue after the start")
        result["issuedUtc"] = now.isoformat().replace("+00:00", "Z")
        with PATH.open("x") as f:
            f.write(json.dumps(result, allow_nan=False, separators=(",", ":")) + "\n")
        print("Saved 60 Rotation predictions", result["issuedUtc"])
