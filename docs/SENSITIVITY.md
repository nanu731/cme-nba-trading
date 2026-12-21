# How much do three training-game corrections matter?

Correcting the Lakers’ turnover count changed Paired’s 2025–26 test RMSE by less than 0.002 points at either horizon. The weekly error fell slightly and the four-week error rose slightly. With both Las Vegas venue flags corrected too, the largest change to any of the 30 teams’ December 19, 2026 projections was 0.078 points or less.

## Reconciliation

- **March 2, 2024, Denver at Los Angeles.** In [SportsDataverse’s ESPN export](https://github.com/sportsdataverse/sportsdataverse-data/releases/download/espn_nba_team_boxscores/team_box_2024.csv), game `401585497` records 7 player turnovers plus 8 team turnovers for the Lakers. That sum passes the importer’s arithmetic check. The [NBA scorer’s report](https://statsdmz.nba.com/pdfs/20240302/20240302_DENLAL.pdf) shows 7 in both the player total and the Lakers’ **TOT TO** field. The other inputs for both teams agree with the report. Changing 15 to 7 raises the Lakers’ turnover term from −75 to −35 and their game contribution from −147 to −107. Denver stays at +102 because the [formula](MECHANICS.md) penalizes only a team’s own turnovers.
- **December 7, 2023, Las Vegas.** The [schedule export](https://github.com/sportsdataverse/sportsdataverse-data/releases/download/espn_nba_schedules/nba_schedule_2024.csv) marks two semifinals as non-neutral. The NBA reports place [Indiana–Milwaukee](https://statsdmz.nba.com/pdfs/20231207/20231207_INDMIL.pdf) and [New Orleans–Los Angeles](https://statsdmz.nba.com/pdfs/20231207/20231207_NOPLAL.pdf) at T-Mobile Arena in Las Vegas. The venue check assigns both sides a venue value of zero. This assumes no home advantage there.

## Changes from the frozen run

All values are in game-contribution points. Signed differences subtract the [frozen Paired results](STUDY.md) from each rerun. Bias is forecast minus actual. All three corrections precede the first validation window, so they affect fitting but leave outcomes unchanged.

| Correction | Days | Δ validation RMSE | Δ test RMSE | Δ test MAE | Δ test bias |
| --- | ---: | ---: | ---: | ---: | ---: |
| Turnovers | 7 | −0.001971760 | −0.000373197 | +0.000522994 | +0.004370887 |
| Turnovers | 28 | −0.003370637 | +0.001195786 | −0.003568694 | +0.019628805 |
| Venues | 7 | −0.003184099 | −0.000412109 | −0.000055080 | 0.000000000 |
| Venues | 28 | −0.013368120 | −0.001577970 | −0.000278499 | 0.000000000 |
| Both | 7 | −0.005149495 | −0.000785048 | +0.000467921 | +0.004370887 |
| Both | 28 | −0.016702586 | −0.000381229 | −0.003847325 | +0.019628805 |

The largest **absolute change in a team forecast** was higher in validation. The 150-day half-life gives the affected games progressively less weight at later forecast dates.

| Correction | Days | 2024–25 validation | 2025–26 test | Dec 19 snapshot |
| --- | ---: | ---: | ---: | ---: |
| Turnovers | 7 | 0.861251 | 0.156390 | 0.022450 |
| Turnovers | 28 | 2.685445 | 0.514998 | 0.063038 |
| Venues | 7 | 0.333495 | 0.050561 | 0.004334 |
| Venues | 28 | 1.048671 | 0.165196 | 0.015598 |
| Both | 7 | 1.090958 | 0.199092 | 0.026784 |
| Both | 28 | 3.714232 | 0.670517 | 0.077451 |

Each run recalibrated the Paired prediction ranges on 2024–25 alone. Test coverage stayed at 574 of 720 weekly team windows and 142 of 180 four-week windows across all runs.

## Reproduction and limits

Run `python3 -B src/sensitivity.py` from the repository root with the original local `private/games.json` identified by [sources.json](../data/sources.json). The [script](../src/sensitivity.py) checks the file hashes against commit `183ca18`, then reproduces the Paired forecasts in [windows.csv](../data/windows.csv) and [web/study.json](../web/study.json) and the published error metrics within 0.00000001 points. It checks dates, teams, game counts and outcomes for every historical window. Each scenario starts from a fresh in-memory copy and writes no study files.

This is a post hoc check of three flagged games. It keeps the [protocol](SPEC.md), model and parameters fixed. It cannot estimate the frequency of other box or schedule errors, establish independent forward performance or justify choosing a different model from the test results.

## Common calendar shocks

The [portfolio test](../src/sensitivity.py) uses the 95th percentile of the equal-weight average Paired overprediction for 30 teams in each non-overlapping test window. Positive means the average score came in below forecast. Compare the original aligned blocks against 10,000 independent cross-team draws with replacement from each team's own windows, NumPy seed 20261221. This destroys common calendar shocks but preserves each team's marginal distribution in expectation.

| Days | Original blocks | Joint points | Independent points |
| --- | ---: | ---: | ---: |
| 7 | 24 | 7.03 | 49.02 |
| 28 | 6 | 15.61 | 104.88 |

League-wide offsets are strong in this archive. Some scoring components cancel by construction. Do not infer that a selected subset, a long/short book or several contracts referencing one game will enjoy those offsets. Six blocks are inadequate for reliable tail inference. No prices or fills enter this diagnostic.
