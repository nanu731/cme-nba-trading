"""Unattended local Courtline run. See DAILY.md for timestamps and limits."""
import argparse
import fcntl
import hashlib
import json
import math
import os
import shutil
import subprocess
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from tempfile import TemporaryDirectory

import daily
import forward
import reconcile


ROOT = daily.ROOT
LAST = date(2027, 4, 11)
PUBLIC = ("_headers", "market.json", "blends.json", "matchup.json", "optimized.json", "app.mjs", "comparisons.json", "index.html", "audit.html", "issued.json", "mark.svg",
          "logos.mjs", "trend.css", "trend.mjs", "trend.json", "rotation.json", "rotation-forward.json", "depth.json",
          "pricing.mjs", "scanner.mjs", "scan-view.mjs", "ranges.mjs", "research.html", "study.json", "style.css")


def clock():
    return datetime.now(timezone.utc)


def record_paper(folder, forecast):
    raw = subprocess.check_output(["node", ROOT/"scripts/paper.mjs", folder, forecast],timeout=30)
    return json.loads(raw)


def publish(snapshot, checks, codex):
    # Build from an explicit allowlist in isolation. Never deploy the job folder.
    with TemporaryDirectory() as temp:
        web = Path(temp)/"web"
        web.mkdir()
        for file in PUBLIC:
            shutil.copyfile(ROOT/"web"/file, web/file)
        daily.freeze(web/"daily.json", snapshot)
        daily.freeze(web/"checks.json", checks)
        subprocess.run([sys.executable, "-B", ROOT/"src/pages_mcp.py",web,codex],
                       check=True,cwd=ROOT,timeout=180)


def publish_changed(folder, snapshot, checks, codex):
    if not codex:
        return
    # The status may change from pending to due even on an already published day.
    fingerprint=hashlib.sha256(json.dumps([snapshot,checks["days"]],sort_keys=True).encode()).hexdigest()
    marker=folder/"published-status.json"
    if marker.exists() and json.loads(marker.read_bytes())["fingerprint"]==fingerprint:
        return
    publish(snapshot,checks,codex)
    record=dict(at=clock().isoformat(),fingerprint=fingerprint)
    daily.freeze(folder/"published.json",record)
    tmp=folder/"status.tmp"
    tmp.write_text(json.dumps(record))
    os.replace(tmp,marker)


def dashboard(issued,summary):
    view=daily.public_snapshot(issued,summary)
    # Preserve the Dec 20 comparison issued separately from that day's seal.
    if issued["start"]=="2026-12-20" and (ROOT/"web/daily.json").exists():
        companion=json.loads((ROOT/"web/daily.json").read_bytes())
        if companion.get("comparedUtc") and companion["issuedUtc"]==view["issuedUtc"]:
            check=json.loads(json.dumps(companion))
            del check["comparedUtc"]
            for team in check["teams"]:
                for days in ("7","28"):
                    team[days].pop("benchmarks",None)
            if check==view and companion["comparedUtc"]=="2026-12-20T05:43:48.317Z":
                for team in companion["teams"]:
                    for days in ("7","28"):
                        models=team[days].get("benchmarks",{})
                        if not isinstance(models,dict) or any(
                                type(models.get(k)) not in (float,int) or not math.isfinite(models[k])
                                for k in ("Drift","Form","Adjusted")):
                            return view
                return dict(daily.public_snapshot(companion,summary),comparedUtc=companion["comparedUtc"])
    return view


def supplement(folder):
    """Supplemental sources never delay an earlier basketball forecast or paper check."""
    for name, tag in daily.SUPPLEMENT.items():
        path = folder/name
        if not path.exists():
            daily.download(daily.ingest.RELEASES+tag+"/"+name, path)
    with (folder/"nba-audit.log").open("a") as log:
        subprocess.run(["Rscript", "--vanilla", ROOT/"scripts/nba_sources.R", folder],
                       cwd=ROOT, check=True, stdout=log, stderr=log, timeout=240)


def score_forward(folder, season, today):
    for days in forward.DAYS:
        if today.isoformat() < forward.end(days):
            continue
        path = folder/f"forward-{days}.json"
        if not path.exists():
            result = forward.score(forward.read_freeze(),season,days)
            daily.freeze(path,dict(scoredAt=clock().isoformat(),observed=today.isoformat(),
                                   **result))


def seal(folder):
    saved = folder/"seal.json"
    hashes = {name:hashlib.sha256((folder/name).read_bytes()).hexdigest()
              for name in ("forecast.json","audit.json")}
    if not saved.exists():
        daily.freeze(saved,hashes)
    if json.loads(saved.read_bytes()) != hashes:
        raise ValueError("Forecast or audit changed after issuance")
    return hashes


def due(records, today):
    for path in sorted(records.glob("????-??-??/forecast.json")):
        folder = path.parent
        for days in (1,*forward.DAYS):
            end = date.fromisoformat(folder.name) + timedelta(days=days)
            if end <= min(today,LAST+timedelta(days=1)) and not (folder/f"score-{days}.json").exists():
                yield folder, days


def score_due(pending, season, observations, today):
    errors = []
    for folder, days in pending:
        try:
            if not (folder/"seal.json").exists():
                raise ValueError("No issuance digest")
            hashes = seal(folder)
            issued = json.loads((folder/"forecast.json").read_bytes())
            if issued["start"] != folder.name:
                raise ValueError("Unexpected forecast day")
            original = frozen_season(folder,issued)
            result = daily.score_window(issued,original,season,days,today)
            daily.freeze(folder/f"score-{days}.json",dict(scoredAt=clock().isoformat(),
                         originHashes=hashes, observed=today.isoformat(), observations=observations,
                         **result))
        except (ValueError, OSError, KeyError) as error:
            errors.append(f"{folder.name}/{days}d unresolved ({error})")
    if errors:
        raise ValueError(", ".join(errors))


def frozen_season(folder, issued):
    hashes = json.loads((folder/"audit.json").read_bytes())["inputs"]
    for name, expected in hashes.items():
        if hashlib.sha256((folder/name).read_bytes()).hexdigest() != expected:
            raise ValueError("Captured input changed since issuance")
    original = datetime.fromisoformat(issued["issuedUtc"].replace("Z","+00:00"))
    season, _ = daily.collect(folder,original,fetch=False)
    return season


def audit_inputs(folder, patches):
    return dict(bridged=patches, inputs={
        p.name:hashlib.sha256(p.read_bytes()).hexdigest()
        for p in folder.iterdir() if p.name in daily.FILES or p.name.startswith("summary_")})


def issue(folder, today):
    # An interrupted first run may already have sealed the source files.
    audit_path = folder/"audit.json"
    season, patches = daily.collect(folder, clock(), fetch=not audit_path.exists())
    result = daily.plan(daily.previous_seasons()+season, clock())
    audit = audit_inputs(folder, patches)
    tips = [datetime.fromisoformat(r["date"].replace("Z","+00:00"))
            for r in daily.csv_rows(folder/"nba_schedule_2027.csv")
            if r["game_date"] == today.isoformat() and r["season_type"] == "2"
            and r["status_type_name"] != "STATUS_POSTPONED"]
    now = clock()
    if daily.origin(now) != today or (tips and min(tips) <= now):
        raise ValueError("Day changed or first tip passed during collection")
    result["issuedUtc"] = now.isoformat(timespec="milliseconds").replace("+00:00","Z")
    if not daily.freeze(audit_path,audit) and json.loads(audit_path.read_bytes()) != audit:
        raise ValueError("Inputs differ from the saved audit")
    daily.freeze(folder/"forecast.json",result)
    return season


def run(records, codex=None):
    now = clock()
    today = daily.origin(now)
    folder = records/today.isoformat()
    if today > LAST:
        pending = list(due(records,today))
        if today > LAST+timedelta(days=3):
            print("2026–27 regular season closed. No further collection.")
            return
        # Reconcile the last complete forecast windows without creating a new issue.
        folder.mkdir(parents=True,exist_ok=True)
        path = folder/"audit.json"
        season, patches = daily.collect(folder,now,fetch=not path.exists())
        audit = audit_inputs(folder,patches)
        if not daily.freeze(path,audit) and audit != json.loads(path.read_bytes()):
            raise ValueError("Closing inputs differ from saved audit")
        score_due(pending,season,audit["inputs"],today)
        checks=reconcile.check(records,folder,season,dict(through=LAST.isoformat(),seasonGames=1230),clock())
        latest=sorted(records.glob("????-??-??/daily.json"))
        if latest and codex:
            # Rebuild the public allowlist from the last sealed issue, without
            # running another paper batch after the last regular-season game.
            prior=latest[-1]
            seal(prior.parent)
            issued=json.loads((prior.parent/"forecast.json").read_bytes())
            summary=json.loads(prior.read_bytes())["paper"]
            view=dashboard(issued,dict(summary,reasons={}))
            if summary["reason"]=="no_entitlement":
                view["paper"]["reason"]="no_entitlement"
            publish_changed(prior.parent,view,checks,codex)
        daily.freeze(records/"season-checked.json",dict(at=clock().isoformat()))
        return
    folder.mkdir(parents=True,exist_ok=True)
    forecast = folder/"forecast.json"
    season = None
    if not forecast.exists():
        try:
            season = issue(folder,today)
        except Exception:
            # Preserve evidence even when the NBA files are unavailable.
            gap = folder/"unavailable.json"
            daily.freeze(gap,dict(start=today.isoformat()))
            print(json.dumps(record_paper(records,gap)),flush=True)
            raise
    issued = json.loads(forecast.read_bytes())
    if issued["start"] != today.isoformat():
        raise ValueError("Unexpected forecast day")
    seal(folder)
    summary = record_paper(records,forecast)
    print(json.dumps(summary),flush=True)
    view = dashboard(issued,summary)
    daily.freeze(folder/"daily.json",view)
    failed = []
    try:
        season=season or frozen_season(folder,issued)
        checks=reconcile.check(records,folder,season,issued,clock())
        publish_changed(folder,view,checks,codex)
    except Exception as error:
        failed.append("index checks or publication "+type(error).__name__)
    try:
        missing = any(today.isoformat() >= forward.end(n) and
                      not (records/f"forward-{n}.json").exists() for n in forward.DAYS)
        if missing:
            score_forward(records,season or frozen_season(folder,issued),today)
    except Exception as error:
        failed.append("forward scoring "+str(error))
    try:
        pending = list(due(records,today))
        if pending:
            inputs = json.loads((folder/"audit.json").read_bytes())["inputs"]
            score_due(pending,season or frozen_season(folder,issued),inputs,today)
    except Exception as error:
        failed.append("daily scoring "+str(error))
    if not (folder/"supplement.json").exists():
        try:
            supplement(folder)
            daily.freeze(folder/"supplement.json",dict(at=clock().isoformat(),inputs={
                name:hashlib.sha256((folder/name).read_bytes()).hexdigest() for name in daily.SUPPLEMENT}))
        except Exception as error:
            failed.append("NBA source audit "+type(error).__name__)
    if failed:
        raise RuntimeError(", ".join(failed))
    print("Daily run complete",today.isoformat(),clock().isoformat(),flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--records",type=Path,default=ROOT/"private/records")
    parser.add_argument("--cloudflare-mcp",type=Path,help="Publish through the signed-in Codex Cloudflare MCP client")
    args = parser.parse_args()
    os.umask(0o077)
    records = args.records.resolve()
    os.chdir(ROOT)
    records.mkdir(parents=True,exist_ok=True)
    with (records/"run.lock").open("a") as lock:
        try:
            fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        except BlockingIOError:
            sys.exit("Another daily job is active")
        run(records,args.cloudflare_mcp)
