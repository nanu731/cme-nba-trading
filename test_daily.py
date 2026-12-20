import unittest
from copy import deepcopy
from datetime import date

from daily import bridge


class BridgeTest(unittest.TestCase):
    def setUp(self):
        self.schedule = dict(game_id="100", season="2027", season_type="2", game_date="2026-12-19",
                             date="2026-12-20T02:00Z", home_abbreviation="BOS", away_abbreviation="DEN",
                             status_type_name="STATUS_SCHEDULED", status_type_completed="false",
                             neutral_site="false", notes_headline="")
        values = {"fieldGoalsMade-fieldGoalsAttempted":"38-89",
                  "threePointFieldGoalsMade-threePointFieldGoalsAttempted":"12-30",
                  "freeThrowsMade-freeThrowsAttempted":"22-27", "totalRebounds":"44",
                  "offensiveRebounds":"10", "defensiveRebounds":"34", "assists":"25",
                  "steals":"8", "blocks":"5", "turnovers":"10", "teamTurnovers":"2",
                  "totalTurnovers":"12"}
        teams, scores = [], []
        for side, code, pts in [("home", "BOS", 110), ("away", "DEN", 108)]:
            values["freeThrowsMade-freeThrowsAttempted"] = str(pts-88)+"-27"
            team = dict(homeAway=side, team=dict(abbreviation=code))
            teams.append(dict(**team, statistics=[dict(name=k,displayValue=v) for k,v in values.items()]))
            scores.append(dict(**team, score=str(pts)))
        match = dict(id="100", date=self.schedule["date"], neutralSite=False, competitors=scores,
                     status=dict(type=dict(completed=True, name="STATUS_FINAL")))
        self.summary = dict(header=dict(id="100", season=dict(year=2027,type=2), competitions=[match]),
                            boxscore=dict(teams=teams),
                            plays=[dict(type=dict(text="End Game"),homeScore=110,awayScore=108)])

    def test_final_is_cross_checked_against_last_play(self):
        row, boxes = bridge(self.schedule, self.summary)
        self.assertEqual(row["home_score"],"110")
        self.assertEqual(boxes[1]["total_turnovers"],"12")
        self.assertEqual(self.schedule["status_type_name"],"STATUS_SCHEDULED")
        for keys, bad in [(["header","id"],"other"), (["plays",0,"awayScore"],110),
                          (["header","competitions",0,"status","type","completed"],False),
                          (["boxscore","teams",0,"team","abbreviation"],"DEN")]:
            changed=deepcopy(self.summary)
            part=changed
            for key in keys[:-1]:
                part=part[key]
            part[keys[-1]]=bad
            with self.assertRaises(ValueError):
                bridge(self.schedule, changed)


class DailyTest(unittest.TestCase):
    def test_archive_is_preserved_and_windows_start_on_issue_day(self):
        from daily import plan
        import gzip, json
        from pathlib import Path
        from datetime import datetime, timezone
        games=json.loads(gzip.decompress(Path("basketball.json.gz").read_bytes()))
        output=plan(games, datetime(2026,12,19,16,tzinfo=timezone.utc))
        self.assertEqual(output["start"],"2026-12-19")
        self.assertEqual(output["through"],"2026-12-18")
        self.assertEqual(output["seasonGames"],410)
        self.assertEqual(len(output["teams"]),30)
        sas=next(t for t in output["teams"] if t["code"]=="SAS")
        self.assertAlmostEqual(sas["7"]["estimate"],255.79579836,5)
        self.assertEqual(sas["7"]["fixtures"][-1]["date"],"2026-12-25")
        with self.assertRaises(ValueError):
            plan(games,datetime(2026,12,20,16,tzinfo=timezone.utc))

    def test_no_forward_date_or_rewriting_daily_records(self):
        from daily import freeze
        from pathlib import Path
        from tempfile import TemporaryDirectory
        with TemporaryDirectory() as target:
            path=Path(target)/'issued.json'
            self.assertTrue(freeze(path, {"a":1}))
            self.assertFalse(freeze(path, {"a":2}))
            self.assertEqual(path.read_text().strip(),'{"a":1}')

    def test_only_known_forecast_fields_go_public(self):
        from daily import public_snapshot
        from pathlib import Path
        import json
        output=json.loads(Path("web/daily.json").read_bytes())
        issued=dict(output,private="secret")
        issued["teams"][0]["28"]["contracts"]=["secret"]
        report=dict(skipped=30,reasons={"no_entitlement":30},scored=0,decisions=0,netUSD=None,quotes="secret")
        result=public_snapshot(issued,report)
        self.assertNotIn("secret",json.dumps(result))
        self.assertNotIn("netUSD",result["paper"])
        self.assertEqual(result["paper"]["reason"],"no_entitlement")

    def test_paper_is_repeatable_without_entitlement(self):
        import json
        from tempfile import TemporaryDirectory
        from pathlib import Path
        from run_daily import record_paper
        with TemporaryDirectory() as temp:
            folder=Path(temp)
            first=record_paper(folder,Path("web/daily.json"))
            second=record_paper(folder,Path("web/daily.json"))
            self.assertEqual(first,second)
            self.assertEqual(first["skipped"],30)
            self.assertIsNone(first["netUSD"])
            self.assertEqual(len((folder/"paper.jsonl").read_text().splitlines()),1)

    def test_fitting_cannot_run_across_first_tip(self):
        from run_daily import issue
        from unittest.mock import patch
        from datetime import datetime, timezone
        from pathlib import Path
        from tempfile import TemporaryDirectory
        first=datetime(2026,12,20,20,tzinfo=timezone.utc)
        with TemporaryDirectory() as t:
            p=Path(t)
            (p/"nba_schedule_2027.csv").write_text(
                "game_date,date,season_type,status_type_name,notes_headline\n"
                "2026-12-20,2026-12-20T20:00Z,2,STATUS_SCHEDULED,\n")
            with patch("run_daily.clock",return_value=first), \
                 patch("daily.collect",return_value=([],[])), \
                 patch("daily.plan",return_value={}), patch("daily.previous_seasons",return_value=[]):
                with self.assertRaisesRegex(ValueError,"tip"):
                    issue(p,date(2026,12,20))
                self.assertFalse((p/"forecast.json").exists())

    def test_rerun_checks_captured_source_hash_before_late_scoring(self):
        from run_daily import frozen_season
        from tempfile import TemporaryDirectory
        from pathlib import Path
        with TemporaryDirectory() as t:
            folder=Path(t)
            (folder/"audit.json").write_text('{"inputs":{"nba_schedule_2027.csv":"wrong"}}')
            (folder/"nba_schedule_2027.csv").write_text("later replacement")
            with self.assertRaisesRegex(ValueError, "changed"):
                frozen_season(folder,{})

    def test_agent_records_are_under_the_journal_private_root(self):
        from install_daily import configuration
        from pathlib import Path
        root=Path("/tmp/Courtline")
        settings=configuration(root)
        args=settings["ProgramArguments"]
        self.assertEqual(Path(args[args.index("--records")+1]).parent,root/"private")
        self.assertEqual(settings["StartCalendarInterval"],[{"Hour":10,"Minute":15},{"Hour":11,"Minute":15}])
