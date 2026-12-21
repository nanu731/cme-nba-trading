# How much can basketball results explain?

The first frozen run uses 6,150 historical games and 410 games of the current season through December 18, 2026. Paired beat no change and trailing form on both test horizons. The results cannot establish a tradable advantage. All 30 seven-day prediction ranges included zero. The December 19 projection start had already passed at build time, so this snapshot cannot count as a forward call.

## Measured error

Lower is better. All errors are in points. RMSE emphasizes large misses. MAE is the mean absolute miss. Bias averages forecast minus realized game contributions.

| Window | Model | 2024–25 validation RMSE | 2025–26 test RMSE | Test MAE | Test bias |
| --- | --- | ---: | ---: | ---: | ---: |
| 7 days | Flat | 225.52 | 229.52 | 183.73 | +17.35 |
| | Form | 201.52 | 203.69 | 163.81 | +0.29 |
| | Adjusted | 185.48 | 187.56 | 153.19 | −2.41 |
| | Paired | 184.53 | 186.64 | 152.01 | −2.46 |
| 28 days | Flat | 639.23 | 663.39 | 537.73 | +69.38 |
| | Form | 520.28 | 554.02 | 434.16 | +6.75 |
| | Adjusted | 471.42 | 490.00 | 397.50 | −9.81 |
| | Paired | 469.07 | 488.32 | 397.51 | −9.98 |

Paired had lower RMSE than Flat in 22 of 24 weekly blocks and all six four-week blocks. The two regressions are close. Adjusted edged Paired by roughly 0.01 point on 28-day MAE. A whole season gives only six complete four-week blocks, with shared opponents and repeated teams. The 720 and 180 team-windows in each split are dependent. A comparison to market prices would be harder than beating Flat.

## Experiment

The [protocol](SPEC.md) and estimator choices were committed before scoring the test season. Each horizon starts on opening day. The [rolling origin](https://otexts.com/fpptr/tscv.html) advances one whole block. Refit with games from 2021–22 onward strictly before the start date, hold parameters fixed for the block, and sum team game predictions. Later origins can learn from earlier blocks. Omit incomplete tails, 55 validation and 53 test games. Evaluate against the regular-game component under the December 2026 weights, even for seasons before this product existed.

- **Flat** predicts zero. It ignores any league-wide drift.
- **Form** multiplies the last 20 games’ mean, including across seasons, by games scheduled. It ignores the opposition and venue.
- **Adjusted** fits a separate effect for each team and each opponent. Both describe the total change.
- **Paired** fits one strength per team and subtracts the opponent's. It shares statistical strength, but expects each matchup's two changes to sum to twice the intercept. Steals and turnovers can break that assumption.

Both weighted least-squares fits have a free intercept. Regressors include venue (+1 home, −1 away, 0 neutral) and relative rest (+1 if only the opponent played yesterday, −1 in reverse). A game of age A days gets weight 2 raised to −A/150. Add 12 times the sum of squared non-intercept coefficients to the weighted squared error to temper small samples. NumPy solves this small system directly. Parameters were fixed for comparison. No odds, player availability, roster, news, recent quote or playoff information is fitted.

Select the lowest validation RMSE separately at each horizon. Divide validation residuals (actual minus forecast) by the square root of games, pool active teams and apply the 10th and 90th percentiles times the new square root of games to the estimate. Zero games means zero change. Selection and interval calibration share the validation period. These are descriptive prediction ranges. Correlated errors and roster shocks can invalidate square-root scaling. Held-out coverage was 79.7% and 78.9%. With 14 games the latter fell to 42/58 (72.4%). There were no inactive rows.

## Data audit and limits

[SportsDataverse](https://github.com/sportsdataverse/sportsdataverse-data) publishes ESPN and NBA Stats exports under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). This study normalizes teams and Eastern dates, reconciles two team boxes per game, checks totals, excludes exhibitions, Cup finals and postseason, and computes original estimates. The 30 teams have 82 scheduled games each in each of six seasons. [Source URLs and hashes](../data/sources.json) pin this run. The [importer](../src/ingest.py) cites scorer reports for eight paired replacements after failed checks, including missing or impossible team turnovers. Revised third-party assets can change later runs.

**This is conditional on the realized schedule and revised boxes.** Cup pairings, venue changes, postponements and corrections can be unknown at the historical cutoff. Date ordering does not prove official availability at 9 a.m. Central. The feed treats some neutral games as home games, including the December 7, 2023 Las Vegas semifinals. Plausible stats can still be wrong. After freezing results, a spot check found 15 Lakers turnovers against Denver on March 2, 2024 in the feed versus 7 in the [official report](https://statsdmz.nba.com/pdfs/20240302/20240302_DENLAL.pdf). At −5 each that lowers the training contribution by 40. Preserve this run for audit. Check any corrected version separately without selecting models again on 2025–26.

The two research windows do not coincide with a scheduled contract endpoint. Do not treat a horizon total as a futures quote or a settlement level. See [market mechanics](MARKETS.md), [window-level estimates and outcomes](../data/windows.csv) and the [paper replay](REPLAY.md). Only forecasts timestamped before a new window begins can count toward a forward test.

## Offline replication

The [normalized basketball archive](../data/basketball.json.gz) contains only game dates, season, team codes, neutral-site flags and the six count fields per side required for this calculation. Future rows have no scores. It is an adaptation of the [SportsDataverse releases](../data/sources.json) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) with the changes documented above. The repository's software license does not replace data attribution requirements. No CME quote, official FSPI level or account record is included.

[Reproduction](../src/reproduce.py) checks the decompressed hash against the manifest, rebuilds in a temporary folder, compares the published data and team report byte for byte and rechecks the issued forecasts. The verified runtime was Python 3.13.9 and NumPy 2.3.5 on macOS arm64. Different numerical libraries can change the last bits, so a byte difference should trigger inspection before treating another build as identical.

## Where Paired missed

[Schedule audit](../src/schedule_audit.py) replays these same non-overlapping blocks offline. Its JSON includes each team's absolute errors and coverage rates for the validation-calibrated 80% range. These are exploratory comparisons on an already examined season. The results do not justify team filters or changes to production weights.

| 2025–26 team windows | Paired RMSE | Half Paired, half Adjusted RMSE | Lowest team MAE | Highest team MAE |
| --- | ---: | ---: | --- | --- |
| 7 days | 186.64 | 186.98 | Oklahoma City 105.86 | Indiana 215.13 |
| 28 days | 488.32 | 488.56 | Boston 144.63 | San Antonio 653.53 |

The equal blend lost slightly at both horizons. Each team's four-week average rests on only six windows. Comparing 30 teams makes extremes particularly unstable.

The next table measures **one team's error in one game**, with forecasts frozen at each block start. Each horizon covers the same 1,177 games. Rest flags record whether a team played yesterday. The host comparison uses consecutive scheduled home-team identities as a rough indicator of movement. It cannot measure distance, time zones or actual travel. First appearances and neutral-site transitions have unknown host changes.

| Condition | Team-games | Weekly forecast MAE | Four-week forecast MAE |
| --- | ---: | ---: | ---: |
| Home | 1,172 | 83.12 | 84.06 |
| Away | 1,172 | 83.12 | 83.97 |
| Equal rest flags | 1,768 | 81.60 | 82.52 |
| Only this team played yesterday | 293 | 88.75 | 89.40 |
| Only opponent played yesterday | 293 | 87.58 | 88.55 |
| Host changed | 1,639 | 83.94 | 84.69 |
| Same host | 667 | 81.19 | 82.47 |

Uneven rest coincided with larger misses on both sides. Opponents share a result, so these observations are dependent. For pairs with three or more nonneutral games we scored the home team once per game. Detroit versus New York had the largest average absolute miss at both horizons (159.12 and 163.56 points in three games). Such a small sample gives little reason to expect this pattern to repeat.

### Does averaging player forecasts help?

The same audit matches Rotation and Depth on issue date, team, games and actual points. A second variant gives equal weight to Rotation, Depth and their NoReports and NoHealth controls to reduce reliance on availability assumptions.

| Test horizon | Windows | Rotation RMSE | Depth | Equal blend | Reduced health weight |
| --- | ---: | ---: | ---: | ---: | ---: |
| 7 days | 720 | 181.04 | 181.35 | 180.98 | 181.11 |
| 28 days | 180 | 468.73 | 474.44 | 469.96 | 470.16 |

The tiny weekly gain reversed at four weeks. Keep the existing forward rules. These are retrospective combinations of archived forecasts, with no new injury information and no independent profit sample.

### Distance and local clocks

For 2025–26 the audit uses one representative airport per scheduled host market. Coordinates come from the public-domain [OurAirports table](https://ourairports.com/data/) rounded to four decimals. It estimates great-circle distance between consecutive games with a 6,371 km Earth radius. Clock shifts compare both IANA time zones at 18:00 UTC on the second game date so a seasonal clock change alone cannot create a trip. First games, neutral games and the following legs remain unknown.

| Schedule proxy | Team-games | 7-day game MAE | 28-day game MAE |
| --- | ---: | ---: | ---: |
| Same airport | 698 | 81.54 | 82.84 |
| Different airport under 1,500 km | 1,121 | 83.66 | 84.30 |
| At least 1,500 km | 487 | 84.26 | 85.22 |
| Unknown | 48 | 87.38 | 87.83 |
| Clock ahead | 394 | 83.99 | 84.53 |
| Clock behind | 407 | 84.47 | 85.51 |
| Same offset | 807 | 83.46 | 84.13 |

The final three rows regroup only different-airport legs. Each error compares a frozen forecast for one game against its actual contribution. The 1,500 km split is exploratory. Errors were slightly higher on long legs. Teams, opponents, rest and home advantage differ across groups. The archive lacks actual itineraries, return trips and circadian adaptation. Keep production weights unchanged.
