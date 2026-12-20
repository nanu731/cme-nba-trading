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
