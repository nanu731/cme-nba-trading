import csv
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

    def write(self,rows):
        (self.official/"grant.json").write_text(json.dumps(self.grant))
        with (self.official/"2026-12-18.csv").open("w") as f:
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

    def test_cup_final_replaces_result_and_adds_title_once(self):
        with patch("reconcile.ingest.box",side_effect=[HOME,AWAY]):
            final=dict(notes_headline="NBA Cup Championship",game_id="1",game_date="2026-12-11",
                       season="2027",status_type_name="STATUS_FINAL",status_type_completed="true",
                       home_abbreviation="BOS",away_abbreviation="DEN")
            boxes=[dict(game_id="1",team_home_away=s) for s in ("home","away")]
            for schedule,pair in [([],boxes),([final,final],boxes),([final],boxes[:1]),([final],boxes+boxes)]:
                with self.assertRaises(ValueError):
                    reconcile.cup(schedule,pair)
            self.assertEqual(reconcile.cup([final],boxes),{"BOS":372,"DEN":-50})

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
