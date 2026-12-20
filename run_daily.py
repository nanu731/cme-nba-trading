"""Unattended local Courtline run. See DAILY.md for timestamps and limits."""
import argparse
import fcntl
import hashlib
import json
import os
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from tempfile import TemporaryDirectory

import daily
import forward


ROOT = daily.ROOT
PUBLIC = ("_headers", "app.mjs", "index.html", "issued.json", "mark.svg",
          "pricing.mjs", "research.html", "study.json", "style.css")


def clock():
    return datetime.now(timezone.utc)


def record_paper(folder, forecast):
    raw = subprocess.check_output(["node", ROOT/"paper.mjs", folder, forecast],timeout=30)
    return json.loads(raw)


def publish(snapshot, wrangler):
    # Build from an explicit allowlist in isolation. Never deploy the job folder.
    with TemporaryDirectory() as temp:
        web = Path(temp)/"web"
        web.mkdir()
        for file in PUBLIC:
            shutil.copyfile(ROOT/"web"/file, web/file)
        daily.freeze(web/"daily.json", snapshot)
        subprocess.run([wrangler, "pages", "deploy", str(web), "--project-name", "cme-nba-trading",
                        "--branch", "main"], check=True, cwd=temp, timeout=150)


def supplement(folder):
    """Supplemental sources never delay an earlier basketball forecast or paper check."""
    for name, tag in daily.SUPPLEMENT.items():
        path = folder/name
        if not path.exists():
            daily.download(daily.ingest.RELEASES+tag+"/"+name, path)
    with (folder/"nba-audit.log").open("a") as log:
        subprocess.run(["Rscript", "--vanilla", ROOT/"nba_sources.R", folder],
                       cwd=ROOT, check=True, stdout=log, stderr=log, timeout=240)


def score_forward(folder, season, today):
    for days in forward.DAYS:
        if today.isoformat() < forward.end(days):
            continue
        path = folder/f"forward-{days}.json"
        if not path.exists():
            result = forward.score(forward.read_freeze(),season,days)
            daily.freeze(path,dict(scoredAt=clock().isoformat(),**result))


def issue(folder, today):
    season, patches = daily.collect(folder, clock())
    result = daily.plan(daily.previous_seasons()+season, clock())
    now = clock()
    if daily.origin(now) != today:
        raise ValueError("Day changed while collecting inputs")
    # Do not include the fitting time in the quote window.
    result["issuedUtc"] = now.isoformat(timespec="milliseconds").replace("+00:00","Z")
    audit = dict(bridged=patches, inputs={
        p.name:hashlib.sha256(p.read_bytes()).hexdigest()
        for p in folder.iterdir() if p.name in daily.FILES or p.name.startswith("summary_")})
    daily.freeze(folder/"audit.json",audit)
    daily.freeze(folder/"forecast.json",result)
    return season


def run(records, wrangler=None):
    now = clock()
    today = daily.origin(now)
    if today.isoformat() > "2027-04-11":
        print("2026–27 regular season closed. No further collection.")
        return
    folder = records/today.isoformat()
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
    summary = record_paper(records,forecast)
    print(json.dumps(summary),flush=True)
    view = daily.public_snapshot(issued,summary)
    daily.freeze(folder/"daily.json",view)
    failed = []
    if wrangler and not (folder/"published.json").exists():
        try:
            publish(view,wrangler)
            daily.freeze(folder/"published.json",dict(at=clock().isoformat()))
        except Exception as error:
            failed.append("publication "+type(error).__name__)
    try:
        if season is None and today.isoformat() >= forward.end(7):
            season,_ = daily.collect(folder,now,fetch=False)
        score_forward(records,season,today)
    except Exception as error:
        failed.append("forward scoring "+str(error))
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
    parser.add_argument("--wrangler",type=Path,help="Publish reviewed site with this installed Wrangler")
    args = parser.parse_args()
    os.umask(0o077)
    records = args.records.resolve()
    records.mkdir(parents=True,exist_ok=True)
    with (records/"run.lock").open("a") as lock:
        try:
            fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        except BlockingIOError:
            sys.exit("Another daily job is active")
        run(records,args.wrangler)
