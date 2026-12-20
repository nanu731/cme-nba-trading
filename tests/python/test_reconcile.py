import csv
import gzip
import json
import unittest
from pathlib import Path
from datetime import date, datetime, timezone
from tempfile import TemporaryDirectory
from unittest.mock import patch

import ingest
import reconcile
from test_forecast import HOME, AWAY


class IndexCheckTest(unittest.TestCase):
    def setUp(self):
        td=TemporaryDirectory()
        self.addCleanup(td.cleanup)
        self.root=Path(td.name)
        self.close=date(2026,12,18)
        self.now=datetime(2026,12,19,15,tzinfo=timezone.utc)
        self.game=dict(date="2026-12-18",home="BOS",away="DEN",h=HOME,a=AWAY)
        self.official=self.root/"official"
        self.official.mkdir()
        self.grant=dict(licenseRef="synthetic evidence",nbaDailyInternal=True,retainAndCompare=True,
                        validFrom="2026-12-10T00:00:00Z",validUntil="2027-01-01T00:00:00Z")
        self.bos=["2026-12-18","NBABOS","7572.00","2026-12-19T15:00:00Z","fixture-1"]
        self.den=["2026-12-18","NBADEN","7424.99","2026-12-19T15:00:00Z","fixture-1"]

    def write(self,rows,day="2026-12-18"):
        (self.official/"grant.json").write_text(json.dumps(self.grant))
        with (self.official/(day+".csv")).open("w") as f:
            writer=csv.writer(f)
            writer.writerow(["close_date","symbol","level","published_utc","release"])
            writer.writerows(rows)

    def report(self):
        return reconcile.compare(self.root,[self.game],{},self.close,self.now)

    def latest(self):
        return {r["code"]:r for r in self.report()["days"][-1]["rows"]}

    def test_publication_clock_and_no_license(self):
        self.assertEqual(reconcile.due(date(2027,3,14)).hour,14)
        rows=self.latest()
        self.assertEqual(len(rows),30)
        self.assertEqual(rows["BOS"]["estimate"],7572)
        self.assertEqual(rows["DEN"]["estimate"],7425)
        self.assertTrue(all(r["official"] is None and r["status"]=="no_license" for r in rows.values()))
        self.now=self.now.replace(hour=14,minute=59)
        self.assertEqual(self.latest()["BOS"]["status"],"pending_publication")

    def test_match_one_cent_difference_and_public_redaction(self):
        self.write([self.bos,self.den])
        rows=self.latest()
        self.assertEqual(rows["BOS"]["status"],"match")
        self.assertEqual(rows["DEN"]["status"],"discrepancy")
        self.assertEqual(rows["DEN"]["differenceCents"],1)
        self.assertEqual(rows["ATL"]["status"],"missing")
        public=json.dumps(reconcile.public(self.report()))
        for private in ["fixture-1","7572.00","7424.99","differenceCents","discrepancy","synthetic evidence"]:
            self.assertNotIn(private,public)

    def test_unusable_records_are_not_matches(self):
        self.write([self.bos,self.bos,self.den])
        self.assertEqual(self.latest()["BOS"]["status"],"invalid")
        for ix,value in [(0,"2026-12-17"),(1,"BOSBM"),(2,"NaN"),(2,"7572.001"),
                         (3,"2026-12-19T15:01:00Z"),(3,"2026-12-19T14:59:59Z"),(4,"")]:
            row=self.bos.copy()
            row[ix]=value
            self.write([row])
            self.assertEqual(self.latest()["BOS"]["status"],"invalid")
        self.grant["validUntil"]="2026-12-19T15:00:00Z"
        self.write([self.bos])
        self.assertEqual(self.latest()["BOS"]["status"],"no_license")

    def test_reject_incomplete_utc_and_submicrosecond_truncation(self):
        for value in ("2026-12-19Z","2026-12-19T15:00:00.0000001Z"):
            with self.subTest(value=value):
                bad=self.bos.copy()
                bad[3]=value
                self.write([bad])
                self.assertEqual(self.latest()["BOS"]["status"],"invalid")
        self.grant["validFrom"]="2026-12-19Z"
        self.write([self.bos])
        self.assertEqual(self.latest()["BOS"]["status"],"no_license")

    def test_cup_final_replaces_result_and_adds_title_once(self):
        common=dict(game_id="1",game_date="2026-12-11",season="2027",season_type="2")
        final=dict(common,notes_headline="NBA Cup Championship",date="2026-12-12T01:00Z",
                   neutral_site="true",status_type_name="STATUS_FINAL",status_type_completed="true",
                   home_abbreviation="BOS",away_abbreviation="DEN",home_score="110",away_score="108")
        boxes=[]
        for side,team in [("home",HOME),("away",AWAY)]:
            boxes.append(dict(common,team_home_away=side,team_abbreviation=final[side+"_abbreviation"],
                              team_score=str(team["pts"]),field_goals_made="38",
                              three_point_field_goals_made="12",free_throws_made=str(team["pts"]-88),
                              assists=str(team["ast"]),blocks=str(team["blk"]),steals=str(team["stl"]),
                              turnovers=str(team["tov"]),team_turnovers="0",total_turnovers=str(team["tov"]),
                              offensive_rebounds="10",defensive_rebounds=str(team["reb"]-10),
                              total_rebounds=str(team["reb"])))
        self.assertEqual(reconcile.cup([final],boxes),{"BOS":372,"DEN":-50})
        for schedule,pair in [([],boxes),([final,final],boxes),([final],boxes[:1]),([final],boxes+boxes),
                              ([final,dict(final,notes_headline="")],boxes),
                              ([final],[dict(boxes[0],steals="999"),boxes[1]]),
                              ([dict(final,season_type="1")],boxes),
                              ([dict(final,date="2026-12-13T01:00Z")],boxes)]:
            with self.subTest(schedule=schedule,pair=pair), self.assertRaises(ValueError):
                reconcile.cup(schedule,pair)

    def test_missing_or_inconsistent_season_cannot_generate_levels(self):
        with self.assertRaises(ValueError):
            reconcile.compare(self.root,[],{},self.close,self.now)
        games=json.loads(gzip.decompress(Path("data/basketball.json.gz").read_bytes()))
        season=[g for g in games if g["season"]==2026]
        duplicate=next(g["date"] for g in season[1:] if g["home"]==season[0]["home"])
        issued=dict(through="2026-12-18",seasonGames=410)
        (self.root/"audit.json").write_text("{}")
        with patch("reconcile.daily.csv_rows",return_value=[]), patch("reconcile.cup",return_value={}):
            for bad,issue in [(season,dict(issued,seasonGames=409)),(season[:-1],issued),
                              ([dict(season[0],season=2025)]+season[1:],issued),
                              ([dict(season[0],home="XXX")]+season[1:],issued),
                              ([dict(season[0],a=None)]+season[1:],issued),
                              ([dict(season[0],date=duplicate)]+season[1:],issued),
                              (season[:-1]+[dict(season[-1],a=AWAY,h=HOME)],issued)]:
                with self.assertRaises(ValueError):
                    reconcile.check(self.root,self.root,bad,issue,self.now)
            self.assertFalse((self.root/"checks-latest.json").exists())
            result=reconcile.check(self.root,self.root,season,issued,self.now)
            self.assertEqual({r["code"] for r in result["days"][-1]["rows"]},ingest.TEAMS)

    def test_final_close_needs_qualification_evidence_even_if_level_agrees(self):
        self.grant["validUntil"]="2027-04-30T00:00:00Z"
        self.write([["2027-04-11","NBABOS","7572.00","2027-04-12T14:00:00Z","final"],
                    ["2027-04-11","NBADEN","7575.00","2027-04-12T14:00:00Z","final"]],"2027-04-11")
        report=reconcile.compare(self.root,[self.game],{},date(2027,4,11),
                                 datetime(2027,4,12,15,tzinfo=timezone.utc))
        last=report["days"][-1]
        self.assertTrue(last["qualificationUnresolved"])
        rows={r["code"]:r for r in last["rows"]}
        for team in ("BOS","DEN"):
            self.assertEqual(rows[team]["status"],"qualification_unresolved")
            self.assertIsNone(rows[team]["differenceCents"])
        self.assertEqual(rows["ATL"]["status"],"missing")
        self.assertEqual(report["alerts"],[])
        view=reconcile.public(report)["days"][-1]
        self.assertTrue(view["methodReview"])
        self.assertEqual(set(view),{"date","dueUtc","methodReview","rows"})

    def test_revisions_keep_prior_private_results(self):
        self.write([self.bos,self.den])
        before=self.report()
        reconcile.save(self.root,before)
        reconcile.save(self.root,before)
        self.den[2]="7425.00"
        self.write([self.bos,self.den])
        reconcile.save(self.root,self.report())
        self.assertEqual(len(list((self.root/"checks").glob("*.json"))),2)
        latest=json.loads((self.root/"checks-latest.json").read_bytes())
        self.assertEqual(len(latest["alerts"]),0)
        self.assertEqual(len(before["alerts"]),1)

    def test_scope_and_method_change_do_not_certify_a_match(self):
        label=date(2026,12,30)
        now=datetime(2027,1,3,tzinfo=timezone.utc)
        self.grant["validUntil"]="2027-02-01T00:00:00Z"
        self.grant["validFrom"]="2027-01-02T00:00:00Z"
        def check():
            self.write([[label.isoformat(),"NBABOS","7572","2026-12-31T15:00:00Z","v1"]],label.isoformat())
            report=reconcile.compare(self.root,[self.game],{},label,now)
            return next(r for r in report["days"][-1]["rows"] if r["code"]=="BOS")
        self.assertEqual(check()["status"],"no_license")
        self.grant["validFrom"]="2026-12-30T00:00:00Z"
        self.assertEqual(check()["status"],"provisional_match")
