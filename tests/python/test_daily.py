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

    def test_duplicate_stat_cannot_replace_a_valid_box_value(self):
        stats = self.summary["boxscore"]["teams"][0]["statistics"]
        stats.append(dict(name="steals", displayValue="9"))
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            bridge(self.schedule, self.summary)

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
        games=json.loads(gzip.decompress(Path("data/basketball.json.gz").read_bytes()))
        output=plan(games, datetime(2026,12,19,16,tzinfo=timezone.utc))
        self.assertEqual(output["start"],"2026-12-19")
        self.assertEqual(output["through"],"2026-12-18")
        self.assertEqual(output["seasonGames"],410)
        self.assertEqual(len(output["teams"]),30)
        sas=next(t for t in output["teams"] if t["code"]=="SAS")
        self.assertAlmostEqual(sas["7"]["estimate"],255.79579836,5)
        self.assertEqual(set(sas["7"]["benchmarks"]), {"Drift","Form","Adjusted"})
        for window in ["7","28"]:
            self.assertAlmostEqual(sum(t[window]["estimate"] for t in output["teams"]),
                                   sum(t[window]["benchmarks"]["Drift"] for t in output["teams"]))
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
        issued["teams"][0]["7"]["benchmarks"]=dict(Form=1,Drift=2,Adjusted=3,raw="secret")
        issued["teams"][0]["28"]["fixtures"]=[dict(date="2026-12-21",opp="BOS",venue=-1,
                                                   change=12.5,raw="secret")]
        report=dict(skipped=30,reasons={"no_entitlement":30},scored=0,decisions=0,netUSD=None,quotes="secret")
        result=public_snapshot(issued,report)
        self.assertNotIn("secret",json.dumps(result))
        self.assertNotIn("netUSD",result["paper"])
        self.assertEqual(result["teams"][0]["7"]["benchmarks"]["Adjusted"],3)
        self.assertEqual(result["teams"][0]["28"]["fixtures"],
                         [dict(date="2026-12-21",opp="BOS",venue=-1,change=12.5)])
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
        from install_daily import PROGRAM, ROOT, configuration
        from pathlib import Path
        from unittest.mock import patch
        root=Path("/tmp/Courtline")
        with patch("install_daily.shutil.which", side_effect=lambda name: f"/usr/local/bin/{name}"):
            settings=configuration(root)
        args=settings["ProgramArguments"]
        self.assertIn(Path(args[2]).relative_to(root).as_posix(), PROGRAM)
        for file in PROGRAM:
            self.assertTrue((ROOT / file).is_file(), file)
        self.assertEqual(Path(args[args.index("--records")+1]).parent,root/"private")
        self.assertIn("--cloudflare-mcp",args)
        self.assertEqual(args[args.index("--cloudflare-mcp")+1],"/usr/local/bin/codex")
        self.assertEqual(settings["StartCalendarInterval"],[{"Hour":10,"Minute":15},{"Hour":11,"Minute":15},
                         {"Month":1,"Day":17,"Hour":10,"Minute":5}])

    def test_optional_mac_installer_names_missing_program(self):
        from install_daily import configuration
        from pathlib import Path
        from unittest.mock import patch
        with patch("install_daily.shutil.which",return_value=None):
            with self.assertRaisesRegex(FileNotFoundError,"node"):
                configuration(Path("/tmp/Courtline"))


class DailyOutcomeTest(unittest.TestCase):
    def setUp(self):
        import ingest
        from test_forecast import game
        self.slate = [game("2027-04-04"), game("2027-04-11", None, None)]
        self.observed = [game("2027-04-04"), game("2027-04-11")]
        self.issued = dict(start="2027-04-05", through="2027-04-04",
                           lastRegularGame="2027-04-11", teams=[
            {"code":code,"7":dict(estimate=0, low=-74, high=74, games=int(code in {"BOS","DEN"}))}
            for code in sorted(ingest.TEAMS)])

    def test_score_only_after_final_day_and_count_active_teams(self):
        from daily import score_window
        with self.assertRaises(ValueError):
            score_window(self.issued, self.slate, self.observed, 7, date(2027,4,11))
        result = score_window(self.issued, self.slate, self.observed, 7, date(2027,4,12))
        self.assertEqual(result["teams"]["BOS"]["actual"], 72)
        self.assertEqual(result["teams"]["DEN"]["actual"], -75)
        self.assertEqual(result["activeTeams"], 2)
        self.assertEqual(result["activeCoverage"], .5)
        self.assertAlmostEqual(result["flatRmse"], result["rmse"])
        self.assertIsNone(result["benchmarkRmse"])
        self.assertEqual(result["activeWidth"],148)
        self.assertEqual(result["activeIntervalScore"],153)

    def test_benchmarks_come_from_issue_only_and_cannot_be_partially_scored(self):
        from daily import score_window
        a = self.issued["teams"]
        for t in a:
            t["7"]["benchmarks"] = dict(Drift=0,Form=0,Adjusted={"BOS":72,"DEN":-75}.get(t["code"],0))
        result=score_window(self.issued,self.slate,self.observed,7,date(2027,4,12))
        self.assertEqual(result["benchmarkRmse"]["Adjusted"],0)
        self.assertEqual(result["benchmarkRmse"]["Drift"],result["flatRmse"])
        del a[0]["7"]["benchmarks"]
        with self.assertRaises(ValueError):
            score_window(self.issued,self.slate,self.observed,7,date(2027,4,12))

    def test_swapped_venue_changed_rest_or_incomplete_final_cannot_be_scored(self):
        from daily import score_window
        prior, last = self.observed
        for changed in [[last], [prior, dict(last, home="DEN",away="BOS")],
                        [prior, dict(last, neutral=True)], [prior, dict(last, h=None)]]:
            with self.assertRaises(ValueError):
                score_window(self.issued, self.slate, changed, 7, date(2027,4,12))

    def test_game_day_only_matches_that_days_players_and_preserves_components(self):
        from daily import score_window
        self.issued.update(start="2027-04-11",through="2027-04-10")
        for t in self.issued["teams"]:
            t["7"]["fixtures"] = []
            if t["code"] in ("BOS","DEN"):
                t["7"]["fixtures"].append(dict(date="2027-04-11",change=0,
                    opp="DEN" if t["code"]=="BOS" else "BOS"))
        result=score_window(self.issued,self.slate,self.observed,1,date(2027,4,12))
        self.assertEqual(result["activeTeams"],2)
        self.assertEqual(result["mae"]["Paired"],73.5)
        self.assertEqual(result["teams"]["BOS"]["parts"]["Result"],50)
        self.assertEqual(result["teams"]["DEN"]["actual"],-75)
        self.assertNotIn("Adjusted",result["mae"])
        for t in self.issued["teams"]:
            t["7"]["benchmarks"]=dict(Drift=0,Form=1,Adjusted=2)
            for f in t["7"]["fixtures"]:
                f["benchmarks"]=dict(Drift=0,Form=1)
        with self.assertRaisesRegex(ValueError,"Partial"):
            score_window(self.issued,self.slate,self.observed,1,date(2027,4,12))
        for t in self.issued["teams"]:
            for f in t["7"]["fixtures"]:
                f["benchmarks"]["Adjusted"]=2
        self.assertEqual(score_window(self.issued,self.slate,self.observed,1,date(2027,4,12))
                         ["mae"]["Adjusted"],73.5)
        with self.assertRaises(ValueError):
            score_window(self.issued,self.slate,self.slate,1,date(2027,4,12))
        with self.assertRaises(ValueError):
            score_window(self.issued,[],[],1,date(2027,4,12))
        for t in self.issued["teams"]:
            t["7"]["fixtures"] = []
        self.assertIsNone(score_window(self.issued,[],[],1,date(2027,4,12))["mae"])

    def test_april_close_scores_once_without_issuing_or_logging_a_trade(self):
        from tempfile import TemporaryDirectory
        from pathlib import Path
        from datetime import datetime, timezone
        from unittest.mock import patch
        import daily, run_daily, json
        with TemporaryDirectory() as temp:
            root = Path(temp)
            first = root/self.issued["start"]
            daily.freeze(first/"forecast.json", self.issued)
            daily.freeze(first/"audit.json", {"inputs":{}})
            run_daily.seal(first)
            now = datetime(2027,4,12,15,tzinfo=timezone.utc)
            with patch("run_daily.clock",return_value=now), \
                 patch("run_daily.reconcile.check") as checks, \
                 patch("daily.collect",return_value=(self.observed, [])), \
                 patch("run_daily.frozen_season",return_value=self.slate), \
                 patch("run_daily.issue") as issue, patch("run_daily.record_paper") as paper:
                run_daily.run(root)
                score = first/"score-7.json"
                original = score.read_bytes()
                self.assertEqual(json.loads(original)["activeTeams"], 2)
                run_daily.run(root)
                self.assertEqual(original, score.read_bytes())
                self.assertFalse((first/"score-28.json").exists())
                issue.assert_not_called()
                paper.assert_not_called()
                self.assertEqual(checks.call_count,2)
                with patch("run_daily.clock",return_value=now.replace(day=14)):
                    run_daily.run(root)
                with patch("run_daily.clock",return_value=now.replace(day=15)):
                    run_daily.run(root)
                self.assertEqual(checks.call_count,3)
                self.assertEqual(original,score.read_bytes())
            (first/"forecast.json").write_text("{}")
            with self.assertRaisesRegex(ValueError, "changed"):
                run_daily.seal(first)


class PublicationTest(unittest.TestCase):
    def test_companion_only_shares_reviewed_challengers(self):
        import json,run_daily
        from unittest.mock import patch
        from pathlib import Path
        from tempfile import TemporaryDirectory
        companion=json.loads(Path("web/daily.json").read_bytes())
        paper=companion["paper"]
        summary=dict(paper,reasons={paper["reason"]:30})
        issued=deepcopy(companion)
        for team in issued["teams"]:
            for days in ("7","28"):
                del team[days]["benchmarks"]
        with TemporaryDirectory() as td, patch("run_daily.ROOT",Path(td)):
            path=Path(td)/"web/daily.json"
            path.parent.mkdir()
            path.write_text(json.dumps(companion))
            self.assertEqual(run_daily.dashboard(issued,summary),companion)
            companion["teams"][0]["7"]["benchmarks"]["other"]="private"
            path.write_text(json.dumps(companion))
            self.assertNotIn("other",json.dumps(run_daily.dashboard(issued,summary)))

    def test_pages_waits_for_deployment_and_does_not_accept_a_failed_stage(self):
        from unittest.mock import Mock, patch
        import pages_mcp
        active=Mock(side_effect=[{"name":"deploy","status":"active"},
                                 {"name":"deploy","status":"success"}])
        with patch("time.sleep"):
            pages_mcp.confirm(active,"id")
        self.assertEqual(active.call_count,2)
        with self.assertRaisesRegex(RuntimeError,"failed"):
            pages_mcp.confirm(Mock(return_value={"name":"deploy","status":"failure"}),"id")

    def test_pending_to_due_publishes_again_even_with_original_marker(self):
        from tempfile import TemporaryDirectory
        from pathlib import Path
        from unittest.mock import patch
        import run_daily
        with TemporaryDirectory() as temp, patch("run_daily.publish") as publish:
            folder=Path(temp)
            (folder/"published.json").write_text('{"at":"initial"}')
            for status in ("pending_publication","pending_publication","no_license","no_license"):
                checks=dict(checkedUtc=str(publish.call_count),days=[dict(rows=[dict(status=status)])])
                run_daily.publish_changed(folder,{},checks,"codex")
            self.assertEqual(publish.call_count,2)
            self.assertEqual((folder/"published.json").read_text(),'{"at":"initial"}')
