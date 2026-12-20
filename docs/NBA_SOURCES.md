# Daily NBA data checks

[The R audit](../scripts/nba_sources.R) compares recorded possession counts and scoring
across the captured files. Its results stay separate from forecast inputs,
paper decisions and the frozen study. A successful audit can report disputed
scores. Those games are excluded from the possession comparison.

## December 20, 2026 UTC capture

The SportsDataverse [ESPN play log](https://github.com/sportsdataverse/sportsdataverse-data/releases/tag/espn_nba_pbp)
had 203,005 events through December 18, including the NBA Cup final. Excluding
that final left 410 regular games. All 820 [team boxes](https://github.com/sportsdataverse/sportsdataverse-data/releases/tag/espn_nba_team_boxscores)
matched the [schedule](https://github.com/sportsdataverse/sportsdataverse-data/releases/tag/espn_nba_schedules).
409 ESPN end markers matched both scores. The [NBA Stats play log](https://github.com/sportsdataverse/sportsdataverse-data/releases/tag/nba_stats_pbp)
had 398 game IDs. The ESPN play log supplied an explicit NBA ID for 397 regular
games, of which 396 agreed on both scores. The two conflicts were distinct.

| Away at home | Schedule and boxes, away–home | Play log, away–home |
| --- | --- | --- |
| [New York at Minnesota, Nov 19](https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=401910021) | 102–99 | ESPN end marker 102–97 |
| [Memphis at Golden State, Oct 23](https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=401909850) | 111–108 | NBA 0022600101 period end 111–106 |

In the remaining 816 team games, the mean number of labelled offensive possessions
was **98.67**. The mean absolute difference from a box estimate was **2.85
possessions** per team game. The estimate adds field goal attempts, 0.44 times
free throw attempts and total turnovers, then subtracts offensive rebounds.
The audit counts each distinct game and possession number once, checks that it
belongs to one offense, and ignores events with no possession label. Neither
measure establishes a true possession count. These are whole-game totals including
overtime. Both packages agreed on effective field goal percentage at the precision
of BasketballAnalyzeR's output.

The [December 19 scoreboard](https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=20261219)
already had four more finals. The four ESPN summaries yielded 520, 479, 496
and 479 plays for games 401910145 through 401910148 respectively. Each end
marker matched both summary boxes. These checks stay separate because the
single-game response lacks the archive's possession labels.

The [injury release](https://github.com/sportsdataverse/sportsdataverse-data/releases/tag/nba_stats_injury_report)
had 1,116 report versions. The latest was December 18 at 00:00 Eastern,
verified against the publisher's CSV. A later scheduled game in that file
does not indicate a fresher report. Published report times and event clocks
cannot prove when a given record first became observable. Unsubmitted reports
remain unknown. The forecast does not infer player availability from this file.

## Repeatable checks

`Rscript --vanilla scripts/nba_sources.R [folder]` reads one season from a local capture,
defaulting to `private/capture`. It uses `nba_schedule_YEAR.csv`,
`team_box_YEAR.csv`, `play_by_play_YEAR.rds`, optional
`nba_play_by_play_YEAR.rds`, `injury_report_YEAR.rds` and any
`summary_GAMEID.json`. YEAR is the ending year of the season. Use trusted
publisher files only. Release assets can be revised, so each day's results
apply to the saved bytes. `Rscript --vanilla tests/r/test_nba_sources.R` checks score
conflicts, missing boxes, duplicate end markers and possession attribution
with synthetic data.

- R 4.6.0 used the existing dplyr, jsonlite and [hoopR 3.0.0](https://github.com/sportsdataverse/hoopR).
  The audit calls hoopR's ESPN play and box parsers offline. The single-game
  [nba_pbp](https://hoopr.sportsdataverse.org/reference/nba_live_boxscore)
  function is part of hoopR. Its direct V3 probe for 0022600101 returned no
  usable play data. The NBA Stats comparison therefore reads archived events
  and matches NBA IDs as strings to preserve leading zeros. ESPN's sequence
  can include replays after the end marker. The two archives may share ordering
  corrections, so agreement gives limited independent confirmation.
- [nbastatR 0.1.153](https://github.com/abresler/nbastatR/tree/7280485bb5841bd83aadda8f93cb4f6d3711a120)
  supplied `calculate_efg_pct()`. A separate `nba_teams()` probe returned
  92 entries, including non-NBA teams, after increasing the process-local
  read buffer to 8 MB. The daily check does not rely on that directory.
- [BasketballAnalyzeR 0.8.1](https://cran.r-project.org/package=BasketballAnalyzeR)
  supplied [fourfactors](https://github.com/sndmrc/BasketballAnalyzeR/blob/master/R/fourfactors.R).
  Each team row is paired to its opponent by game and team ID. Both added
  packages and the required CRAN dependencies live under ignored
  `private/rlib`. The audit performs no installs or downloads.

SportsDataverse publishes its [release data under CC BY 4.0](https://github.com/sportsdataverse/sportsdataverse-data#license).
The counts above are derived from those datasets. The raw releases and direct
ESPN responses stay private.
