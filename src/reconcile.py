"""Rebuild regular-season NBA index levels and check licensed EOD records privately."""
import csv
import hashlib
import io
import json
import os
import re
from collections import Counter, defaultdict
from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal
from tempfile import NamedTemporaryFile
from zoneinfo import ZoneInfo

import daily
import ingest
from forecast import contributions


FIRST = date(2026,12,14)
LAST = date(2027,4,11)
CENTRAL = ZoneInfo("America/Chicago")
FIELDS = ["close_date","symbol","level","published_utc","release"]
SYMBOLS = {"NBA"+code:code for code in ingest.TEAMS}


def due(label):
    return datetime.combine(label+timedelta(days=1),time(9),CENTRAL).astimezone(timezone.utc)


def cup(schedule, boxes):
    # In this season the Cup final precedes the first published close. The other
    # Cup games already count as regular-season games. Keep the forecast unchanged.
    final, = [g for g in schedule if "NBA Cup Championship" in g["notes_headline"]]
    if (final["season"]!="2027" or date.fromisoformat(final["game_date"])>=FIRST
            or sum(g["game_id"]==final["game_id"] for g in schedule)!=1):
        raise ValueError("Unverified Cup final")
    # Bypass only the Cup headline exclusion on a copy, retaining all game and box checks.
    game, = ingest.normalize([dict(final,notes_headline="")],boxes,through=FIRST.isoformat())
    if game["home"]==game["away"]:
        raise ValueError("Invalid Cup matchup")
    result={}
    for side,opp in (("home","a"),("away","h")):
        own,other=game[side[0]],game[opp]
        parts=contributions(own,other)
        parts["Result"]=350 if own["pts"]>other["pts"] else -25
        result[game[side]]=sum(parts.values())
    return result


def utc(value):
    if not isinstance(value,str) or not re.fullmatch(
            r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:[.][0-9]{1,6})?Z",value):
        raise ValueError("Require UTC")
    return datetime.fromisoformat(value[:-1]+"+00:00")


def grant(folder,now):
    try:
        g=json.loads((folder/"grant.json").read_bytes())
        if (isinstance(g,dict) and g.get("nbaDailyInternal") is True and g.get("retainAndCompare") is True
                and isinstance(g.get("licenseRef"),str) and g["licenseRef"].strip()
                and utc(g["validFrom"])<=now<utc(g["validUntil"])):
            return g["licenseRef"],utc(g["validFrom"])
    except (OSError,KeyError,ValueError):
        pass
    return None,None


def levels(folder,label,now,valid_from):
    if now<due(label):
        return "pending_publication",{},None
    if valid_from is None or due(label)<valid_from:
        return "no_license",{},None
    try:
        raw=(folder/(label.isoformat()+".csv")).read_bytes()
    except FileNotFoundError:
        return "missing",{},None
    except OSError:
        return "invalid",{},None
    digest=hashlib.sha256(raw).hexdigest()
    result={}
    try:
        rows=csv.DictReader(io.StringIO(raw.decode("utf-8-sig")),strict=True)
        if rows.fieldnames!=FIELDS:
            raise ValueError("Expected a normalized NBA daily release")
        for r in rows:
            code=SYMBOLS[r["symbol"]]
            if (None in r or None in r.values() or r["close_date"]!=label.isoformat()
                    or not due(label)<=utc(r["published_utc"])<=now
                    or not re.fullmatch(r"-?[0-9]{1,10}([.][0-9]{1,2})?",r["level"])
                    or not r["release"].strip()):
                raise ValueError("Unusable NBA close")
            result[code]=None if code in result else r
    except (csv.Error,KeyError,ValueError):
        return "invalid",{},digest
    return "missing",result,digest


def compare(records,season,bonus,through,now):
    if not FIRST<=through<=LAST or now.tzinfo is None:
        raise ValueError("Unsupported comparison day")
    folder=records/"official"
    license_ref,valid_from=grant(folder,now)
    changes=defaultdict(Counter)
    for g in season:
        if g["date"]>through.isoformat():
            continue
        # The first release includes all earlier season games under the launch weights.
        label=max(FIRST,date.fromisoformat(g["date"]))
        for side,opp in (("home","a"),("away","h")):
            changes[label][g[side]]+=sum(contributions(g[side[0]],g[opp]).values())
    if not changes:
        raise ValueError("No completed games through comparison day")
    days,alerts,totals=[],[],Counter()
    label=FIRST
    while label<=through:
        totals.update(changes[label])
        fallback, official, digest=levels(folder,label,now,valid_from)
        review=due(label).date()>=date(2026,12,31)
        rows=[]
        for code in sorted(ingest.TEAMS):
            amount=bonus.get(code,0)
            estimate=7500+totals[code]+amount
            record=official.get(code)
            diff=None
            status="invalid" if code in official else fallback
            # The last regular-season close can include qualification awards absent from boxes.
            if record and label==LAST:
                status="qualification_unresolved"
            elif record:
                diff=estimate*100-int(Decimal(record["level"])*100)
                status="discrepancy" if diff else "match"
                if review:
                    status="provisional_"+status
                if diff:
                    alerts.append(dict(date=label.isoformat(),code=code,differenceCents=diff,
                                       methodReview=review))
            rows.append(dict(code=code,regular=totals[code],cup=amount,estimate=estimate,
                             status=status,official=record,differenceCents=diff))
        days.append(dict(date=label.isoformat(),dueUtc=due(label).strftime("%Y-%m-%dT%H:%M:%SZ"),
                         methodReview=review,qualificationUnresolved=label==LAST,rows=rows,sourceHash=digest))
        label+=timedelta(days=1)
    return dict(checkedUtc=now.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                days=days,licenseRef=license_ref,alerts=alerts)


def public(report):
    # Never publish a licensed level, signed gap, agreement, source, or credential.
    days=[]
    for d in report["days"][-7:]:
        rows=[]
        for r in d["rows"]:
            row={k:r[k] for k in ("code","regular","cup","estimate")}
            row["status"]=r["status"] if r["status"] in {
                "no_license","pending_publication","missing","invalid"} else "private"
            rows.append(row)
        days.append(dict(date=d["date"],dueUtc=d["dueUtc"],methodReview=d["methodReview"],rows=rows))
    return dict(checkedUtc=report["checkedUtc"],days=days)


def save(records,report):
    # A second check may pick up a late or corrected publication. Retain both versions.
    fingerprint=hashlib.sha256(json.dumps({k:v for k,v in report.items() if k!="checkedUtc"},
                                         sort_keys=True).encode()).hexdigest()
    daily.freeze(records/"checks"/(fingerprint+".json"),report)
    with NamedTemporaryFile(dir=records,delete=False,mode="w") as handle:
        json.dump(report,handle,separators=(",",":"))
        handle.flush()
        os.fsync(handle.fileno())
    os.replace(handle.name,records/"checks-latest.json")


def check(records,folder,season,issued,now):
    appearances=[(g["date"],g[side]) for g in season for side in ("home","away")]
    if (any(g["season"]!=daily.SEASON for g in season)
            or len(set(appearances))!=len(appearances)
            or Counter(team for _,team in appearances)!=Counter({code:82 for code in ingest.TEAMS})):
        raise ValueError("Index schedule coverage mismatch")
    if (sum(g["date"]<=issued["through"] for g in season)!=issued["seasonGames"]
            or any((g["date"]<=issued["through"])!=(g[side] is not None)
                   for g in season for side in ("h","a"))):
        raise ValueError("Index finals differ from the issued season")
    bonus=cup(daily.csv_rows(folder/"nba_schedule_2027.csv"),daily.csv_rows(folder/"team_box_2027.csv"))
    report=compare(records,season,bonus,date.fromisoformat(issued["through"]),now)
    report["inputAudit"]=hashlib.sha256((folder/"audit.json").read_bytes()).hexdigest()
    save(records,report)
    counts=Counter(r["status"] for d in report["days"] for r in d["rows"])
    print("Private index checks",json.dumps(counts),flush=True)
    if report["alerts"]:
        print("INDEX DISCREPANCIES — inspect private checks-latest.json",flush=True)
    return public(report)
