# Depth · can better playing time estimates improve Rotation?

[Interactive results](https://cme-nba-trading.pages.dev/#backtest) · [Protocol](SPEC.md#depth--roster-and-minutes-experiment) · [1,800 matched forecasts](../data/depth_windows.csv) · [Original Rotation](ROTATION.md)

**Keep the original forward comparison and scanner unchanged.** Updating rosters and predicting playing time reduced misplaced minutes in 2025–26. The improvement did not carry through to index accuracy consistently. Neither forecast horizon passed the [prespecified screen](../src/depth_score.py). These are retrospective basketball comparisons. There were no prices, fills or trading returns.

## Did the right players get the minutes?

When we assign ten minutes to the wrong player, ten minutes have to change hands. For each team and game, total the absolute differences between projected and actual minutes across **all** players and divide by two. Count unpredicted appearances and projected players who never played. Scale overtime back to 240 team minutes. The second measure counts only minutes allocated to players absent from the participant box. An explicit 0:00 line counts as present.

| Test measure, per team-game | 7d Rotation | 7d Depth | 28d Rotation | 28d Depth |
| --- | ---: | ---: | ---: | ---: |
| Misplaced minutes | 60.79 | 54.93 | 76.90 | 69.23 |
| Assigned to nonparticipants | 44.36 | 41.15 | 60.71 | 57.87 |
| Misplaced minutes after the opening four weeks | 56.90 | 54.00 | 66.38 | 66.18 |
| Assigned to nonparticipants after those four weeks | 40.31 | 40.17 | 50.02 | 54.86 |

Misplaced minutes fell 9.64% and 9.98%. At seven days the improvement held in every 28-day period and for 29 of 30 teams overall. At 28 days it held in four periods and for 28 teams. The first four weeks supplied **97.8%** of the longer horizon's total reduction. After that, misplaced minutes improved just 0.31% and more minutes went to nonparticipants in every remaining four-week period. Knowing opening rosters helped address the offseason gap. Sustaining a realistic month-long projection remains unresolved.

## Index forecast comparison

All 30 teams, 1,177 regular-season games, 24 seven-day starts and six four-week starts spanning the same 168 days. Root mean squared error (RMSE) measures missed index points, giving larger misses more weight. Lower is better. The prior study's team-only winner equals Paired. Its three-model winner equals Rotation.

| Model | 7d validation | 7d test | 28d validation | 28d test |
| --- | ---: | ---: | ---: | ---: |
| Flat | 225.52 | 229.52 | 639.23 | 663.39 |
| League drift | 224.51 | 228.71 | 634.09 | 659.32 |
| Trailing 20 games | 201.52 | 203.69 | 520.28 | 554.02 |
| Adjusted | 185.48 | 187.56 | 471.42 | 490.00 |
| Paired | 184.53 | 186.64 | 469.07 | 488.32 |
| Half Paired, half Rotation | 180.92 | 182.73 | 457.79 | 475.10 |
| Rotation | 179.63 | **181.04** | 454.10 | 468.73 |
| Rotation without reports | 179.91 | 181.23 | 454.47 | 468.88 |
| Rotation without matchup interactions | 179.20 | 181.19 | 452.23 | **468.16** |
| Roster corrections with prior role weights | 178.72 | 181.17 | 447.61 | 472.96 |
| Depth without transaction and opening lists | 179.29 | 181.61 | 459.02 | 474.21 |
| Depth without reports | 178.72 | 181.74 | 449.38 | 475.08 |
| Depth | 178.78 | 181.35 | 450.55 | 474.44 |
| Validation-selected Depth and Rotation mix | 178.78 | 181.35 | 450.28 | 471.80 |

The 2024–25 validation season picked 100% Depth at seven days and 75% Depth with 25% Rotation at 28 days among the five allowed combinations. Both lost to Rotation on the test. Even Roster, the simpler correction, beat full Depth on both test horizons. Leaving out reports slightly worsened Depth, while leaving out roster updates had mixed effects. These comparisons refit the models separately and cannot isolate causal effects.

Average absolute error improved slightly at seven days (147.95 to 147.71) and worsened at 28 days (372.45 to 379.55). On the exploratory [team ordering check](ROTATION.md), Depth got two additional pairs right out of 10,429 weekly comparisons and 17 fewer out of 2,610 four-week comparisons. Opponents and overlapping team pairs are dependent. None of these comparisons can establish after-cost profitability.

## Consistency

The first pair of columns shows the reduction in misplaced minutes, as a percentage of Rotation's error. The second pair shows Rotation RMSE minus Depth RMSE in index points. A positive number favors Depth. Each row uses the same dates on both horizons.

| Four weeks starting | 7d minutes | 28d minutes | 7d points | 28d points |
| --- | ---: | ---: | ---: | ---: |
| Oct 21, 2025 | +24.98% | +33.82% | +4.40 | +29.14 |
| Nov 18, 2025 | +5.46% | −1.16% | −3.29 | −27.66 |
| Dec 16, 2025 | +4.85% | +0.80% | +1.72 | −9.93 |
| Jan 13, 2026 | +5.81% | +1.25% | −1.71 | +0.37 |
| Feb 10, 2026 | +6.40% | +3.31% | −3.48 | −23.55 |
| Mar 10, 2026 | +3.31% | −2.22% | +0.20 | −17.12 |

Depth beat Rotation on 12 of 24 weekly starts and two of six four-week starts. It beat **both** Paired and Rotation in one of three eight-week phases at seven days and none at 28 days. After omitting each four-week period in turn, it beat both in two of six comparisons and zero of six respectively. Removing March 10 through April 6 left Depth at 183.49 versus Rotation at 183.08 weekly and 467.01 versus 463.76 at 28 days.

**Recent trades.** A team counted if it received or sent a tracked player during the 28 days before issue. In 118 weekly team windows, Depth RMSE was 172.98 versus 170.33 for Rotation. In 29 four-week windows it was 350.23 versus 326.08. Most observations came from February 10 through March 3. Depth assigned 59.81 minutes to nonparticipants in the longer trade slice, up from 56.00. The trade group mixes changes in roles, absences and opponents. It is too concentrated to infer that trades alone caused the deterioration.

## Inputs and temporal controls

- [Opening sheets and identity resolver](../src/opening_rosters.py) use NBA Communications releases dated October 17, 2022, October 23, 2023, October 21, 2024 and October 20, 2025. The script links the archived sheets and describes the transcription. We matched 2,065 of 2,066 entries to NBA IDs known before opening day. New York rookie Mohamed Diawara lacked a prior match. Opening membership replaces the prior season's list. Inactive and two-way players can be members. The opening list takes priority over a same-date waiver in one conflict involving Houston's Trevor Hudgins.
- [NBA player transactions](https://www.nba.com/players/transactions) provided the [movement feed](https://stats.nba.com/js/data/playermovement/NBA_Player_Movement.json). The [importer](../src/trade_history.py) matches IDs and slugs to earlier appearances. Of 481 player trades, two lacked earlier matches and five extra same-day legs collapsed to final destinations. Three [rescission reversals](https://www.nba.com/news/lakers-hornets-trade-rescinded) bring the total to 477. Another 1,988 records cover signings, waivers and claims. The earlier-appearance rule excludes many rookie and fringe moves. Automatic contract expirations are missing. No claim of complete coverage.
- Use transactions dated strictly before each forecast, in order of game, trade, signing or waiver, then opening membership. Later observed games can correct missing moves. Exact public release times and subsequent corrections remain uncertain. Use [prior starting lineups and reports](ROTATION.md#data-checks-and-limits) through 10 a.m. Eastern. Keep the roster and information set fixed. The historical schedule is the one ultimately played. No later roster, actual starters, injuries or trade news can update an open projection.
- [Depth](../src/depth.py) projects candidates from the last 14 games plus arrivals. It carries earlier appearances across clubs and uses eight prior minutes and league-average rates for newcomers without earlier game history. Ridge fits estimate participation and minutes conditional on playing using recent starts, recent minutes, streaks of missed games, tenure, time ahead and reported availability. The penalty is 25 with an unpenalized intercept. Probabilities and durations are bounded, multiplied and redistributed to 240 minutes with a 48-minute cap. Only a game-specific Out report forces zero. Recent status evidence fades with a seven-day half-life over a 14-day lookback and clears after a later appearance.
- [The replay](../src/depth_study.py) retains Rotation's player effects, lineup continuity, matchup features and index fit. Separate training histories at seven and 28 days start with prior roles and update only after completed blocks. All 1,800 original Rotation totals must reproduce within one millionth of an index point. The 2025–26 outcomes were known before this study. The [protocol](SPEC.md#depth--roster-and-minutes-experiment) was fixed before scoring Depth. No post-test retuning.

## Reproduction and next evidence

A clean checkout runs the archived comparison via `python3 src/depth_study.py` and tests it in `make verify`. The checked-in inputs include [opening](../data/opening.csv), [trades](../data/trades.csv) and [other movement](../data/signings.csv) files with numeric IDs. Full replay with `python3 src/depth_study.py --build` requires the original private [Rotation inputs](ROTATION.md#reproduction-and-trading-decision). Rebuilding the transaction and roster CSVs separately also requires the captured movement file and the private opening sheet transcription. Revised sources can fail the hash checks.

The next useful test is a new prospective sample of roster changes with time-stamped active status, contract expirations and minutes in the first few games after a move. Compare the new club's opportunity against the transferred role and measure errors separately for returning starters and reserves. Keep the [December 21 experiment](FORWARD.md) intact. The first-day lineup can be updated in a new issue, never inside an old one.
