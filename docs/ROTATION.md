# Rotation · a player-based forecast for all 30 teams

**Decision on December 20, 2026** · Test Rotation on new games at both horizons. Keep Paired in Daily and the Scanner. The player model reduced historical errors, but most of the improvement came in four weeks. We have no matched price history to measure profit.

[Interactive comparison](https://cme-nba-trading.pages.dev/#backtest) · [Forward comparison](https://cme-nba-trading.pages.dev/#forward) · [Protocol](SPEC.md#rotation-challenger--december-20-2026) · [All 1,800 forecasts](../data/rotation_windows.csv)

## What won

We used the [original dates and team forecasts](../data/windows.csv). The target is each team's total change in [regular-season game contributions](MECHANICS.md). We picked weights separately for each horizon using the 2024–25 validation season. Among the 15 combinations of Paired, Adjusted and Rotation in 25 percentage point steps, **100% Rotation** minimized validation error both times. The five team-only combinations picked 100% Paired both times. Comparing against Paired and that blend amounts to one comparison.

Lower values are better. Root mean squared error (RMSE) gives extra weight to large misses. Mean absolute error (MAE) counts every missed point equally. Results are in index points.

| Model | 7d validation RMSE | 7d test RMSE | 7d test MAE | 28d validation RMSE | 28d test RMSE | 28d test MAE |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Flat | 225.52 | 229.52 | 183.73 | 639.23 | 663.39 | 537.73 |
| League drift | 224.51 | 228.71 | 184.13 | 634.09 | 659.32 | 540.84 |
| Trailing 20 games | 201.52 | 203.69 | 163.81 | 520.28 | 554.02 | 434.16 |
| Adjusted | 185.48 | 187.56 | 153.19 | 471.42 | 490.00 | 397.50 |
| Paired | 184.53 | 186.64 | 152.01 | 469.07 | 488.32 | 397.51 |
| Half Paired, half Rotation | 180.92 | 182.73 | 149.28 | 457.79 | 475.10 | 381.32 |
| **Rotation** | **179.63** | **181.04** | **147.95** | **454.10** | **468.73** | **372.45** |
| Rotation without reports | 179.91 | 181.23 | 148.17 | 454.47 | 468.88 | 372.49 |
| Rotation without matchup interactions | 179.20 | 181.19 | 148.26 | 452.23 | 468.16 | 371.92 |

The 2025–26 test used 1,177 games over the same 168 days at both horizons. All 720 weekly and 180 four-week team windows were active. Rotation cut RMSE by 3.00% and 4.01% and had average forecast minus actual of −1.04 and −7.77 points. It beat Paired for 20 and 18 of the 30 teams respectively.

The last two rows are separately trained diagnostics outside the selection grid. Removing reports changed test RMSE by under 0.2 points in both cases. Removing interaction terms retained the opponent's player profile and slightly improved the four-week result. The simpler variant warrants a separate prospective comparison. Changing the selected model after seeing this table would bias the test.

## How strong is the result?

The [plan](SPEC.md) preceded the first Rotation scores. We already knew the original 2025–26 results when designing Rotation, so this is retrospective evidence. The two horizons reuse games. Teams face one another and neighboring dates share much of the training data.

| Rotation against Paired | 7 days | 28 days |
| --- | ---: | ---: |
| Periods with smaller RMSE | 14 of 24 | 4 of 6 |
| RMSE reduction in points | 5.60 | 19.59 |
| Reduction after omitting each start in turn | 4.28 to 6.89 | 1.67 to 33.01 |
| Middle 95% of whole-date resamples | 0.30 to 11.01 | −11.63 to 58.02 |
| Middle 95% using adjacent date pairs | −0.73 to 11.97 | −12.08 to 54.33 |
| Correlation between forecasts | 0.958 | 0.969 |
| Correlation between errors | 0.976 | 0.971 |

The screen required a positive Rotation weight, at least 1% lower overall RMSE than both controls and a positive gain after dropping any single start. Both passed. A stricter 1% requirement on every omission would fail at 28 days. The smallest four-week gain was 0.36% after omitting March 10. For each resampling check we kept all 30 teams and both forecasts together, used 10,000 draws with seed 20261220 and left weights fixed. The adjacent check sampled pairs of consecutive periods with wraparound. These ranges describe sensitivity to the observed dates. They cannot account for choosing the specification or new seasons.

**Common calendar check.** March 10 through April 6, 2026 contributed 77.3% and 93.1% of the net reduction in summed squared errors. Omitting that same stretch leaves weekly RMSE of 184.60 for Paired and 183.08 for Rotation, a 0.83% gain. At 28 days that becomes 465.43 and 463.76, a 0.36% gain. This exploratory check and the adjacent resamples are the main reasons to wait for fresh evidence.

**Ranking check.** For each start, compare all 435 unordered pairs of teams. Skip ties in actual index changes and award half credit for tied forecasts. On 10,429 comparable weekly pairs Paired ordered 68.7% correctly, Adjusted 68.7% and Rotation 70.0%. On 2,610 four-week pairs the corresponding results were 73.9%, 74.4% and 75.7%. These exploratory comparisons reuse every team many times. They measure the order of contributions, with no prices or trade simulation.

## What Rotation knows

1. Warm up on 2021–22. Starting in 2022–23, build complete non-overlapping blocks from opening day in each regular season. Drop the partial last block. Train separate seven- and 28-day fits using only earlier completed blocks of the same length. After each period closes, add it to training. The 2024–25 and 2025–26 blocks must match the frozen study exactly. No 2026–27 results enter model selection or retrospective scores.
2. Estimate player effects from earlier games. Each player gets a signed fraction of a regulation slot, adjusted for overtime. Ridge regression uses those exposures to explain half the difference in the sides' game contributions. Use a 210-day half-life and penalty 65. This is a game-level adaptation of the regularization idea in [Sill's basketball research](https://supermariogiacomazzo.github.io/STOR538_WEBSITE/Articles/Basketball/Basketball_Sill.pdf). It cannot isolate the impact of an individual possession.
3. Build player rates for points, shot attempts, free throws attempted, threes attempted, offensive and defensive rebounds, assists, steals, blocks and turnovers. Use a 180-day half-life and pull sparse records toward earlier league rates with 300 minutes of prior weight. Shrink plus-minus toward zero with 600 minutes. The model receives projected totals, per-player impact, scoring efficiency contrasts, venue, back-to-back rest and lineup continuity. It receives no team coefficients, predicted scores or errors from either incumbent.
4. Estimate roles from the previous 14 games, with a five-game half-life and a four-minute weight bonus for starting. Use the last team observed for each player. Reweight availability only for a named matchup using the latest eligible report by 10 a.m. Eastern on the first day. Use factors 0, 0.15, 0.50, 0.90 and 1 for Out, Doubtful, Questionable, Probable and Available. These assumptions scale minute weights and are uncalibrated. Unknown or unsubmitted reports leave weights unchanged. Redistribute 240 minutes with a 48-minute cap. Fewer than five projected players triggers a league fallback, unused in validation and test.
5. Measure continuity by how often the ten pairs among the five highest projected minutes started together in earlier games. Compare both groups' expected production and interactions between steals and turnovers, offensive and defensive rebounding, and two-point attempts and blocks in both directions. These are matchup estimates constructed from player boxes and opposing lineups. We have no defender assignment or possession tracking feed.
6. Standardize the pregame features on the training set. Fit ridge with penalty 250 and an unpenalized intercept on both sides' actual game contributions. Sum the appropriate game predictions over the horizon. Rest uses scheduled games, while player history and availability stay fixed at issuance. The historical replay knows which games eventually took place and uses corrected boxes. A reschedule or a corrected stat might have surprised a trader.

## Data checks and limits

[SportsDataverse player box scores](https://github.com/sportsdataverse/sportsdataverse-data/releases/tag/nba_stats_player_boxscores) and [NBA schedules](https://github.com/sportsdataverse/sportsdataverse-data/releases/tag/nba_stats_schedules) matched 6,560 finals through December 18, 2026, including 410 reserved for prospective use. The [converter](../src/player_boxes.py) reconciled scores, minutes and five starters on all 13,120 sides. It kept 140,339 participant lines. It normalized 330 rounded minute strings ending in 60 seconds and kept 22 zero-second appearances and six positive-minute lines with conflicting DNP comments. Player points agreed throughout. We skipped plus-minus for 54 sides with inconsistent totals. Small discrepancies remained in player rebounds (15 sides), assists (9), steals (7), blocks (10) and player turnovers exceeding team turnovers (4). The original team boxes determine the target.

The [report exporter](../scripts/injury_history.R) processes [SportsDataverse injury reports](https://github.com/sportsdataverse/sportsdataverse-data/releases/tag/nba_stats_injury_report) from the [NBA report series](https://www.nba.com/players/injury-report). It reads the archived UTC calendar fields as printed Eastern clocks, selects a single edition and rejects ambiguous joins. An independent review matched all 3,425 applied player-game downgrades across the two horizons including training to unique earlier team participants by normalized name. Archived identifiers and printed times still cannot establish when each entry was first knowable.

| Report coverage | 7d validation | 7d test | 28d validation | 28d test |
| --- | ---: | ---: | ---: | ---: |
| Team appearances | 2,350 | 2,354 | 2,350 | 2,354 |
| At least one exact status | 200 | 244 | 42 | 53 |
| Prior player downgraded on own side | 193 | 239 | 41 | 51 |
| Team windows affected on either side | 224 | 278 | 44 | 58 |

The archived column `out` counts player-game reductions on **either** side. It includes Probable, Questionable and Doubtful. Summing across teams counts each twice. There were 807 distinct applied reductions by player and game at seven days and 167 at 28 days. A missing report does not establish health. A roster inferred from games adjusts late to trades and offseason moves. In a retrospective audit, an average of 44.4 and 60.7 projected minutes per team-game went to players missing from the eventual participant list. That list was used only for diagnosis. Timestamped transactions, fresh rosters and better minute forecasts are priorities for the next preregistered study.

## Same-day availability replay

Would simply switching on a morning report help? We reran all 1,800 forecasts and required exact agreement with every archived control field. For each date we kept the original rolling fit and switched off the report **only at prediction time**. Persistence recomputed both its current and previous disagreements from that path. In contrast, the older NoReports experiment also retrained without reports. Every applied injury adjustment in these validation and test windows concerned a game on the issue date.

Lower RMSE means a smaller typical miss in index points, with larger errors weighted more heavily. Each season has 720 weekly and 180 four-week team forecasts. The two horizons cover the same games. Team and Selected duplicate Paired and Rotation respectively. Blend duplicates Depth weekly.

| Model | 7d validation | 7d test | 28d validation | 28d test |
| --- | ---: | ---: | ---: | ---: |
| Flat | 225.5183 | 229.5247 | 639.2322 | 663.3940 |
| Form | 201.5218 | 203.6851 | 520.2834 | 554.0172 |
| Adjusted | 185.4758 | 187.5598 | 471.4222 | 489.9976 |
| Paired | 184.5304 | 186.6376 | 469.0687 | 488.3174 |
| Drift | 224.5125 | 228.7052 | 634.0889 | 659.3242 |
| Rotation | 179.6310 | 181.0403 | 454.1033 | 468.7314 |
| NoReports | 179.9131 | 181.2282 | 454.4728 | 468.8803 |
| NoMatchup | 179.2024 | 181.1910 | 452.2344 | 468.1557 |
| Team | 184.5304 | 186.6376 | 469.0687 | 488.3174 |
| Selected | 179.6310 | 181.0403 | 454.1033 | 468.7314 |
| Half | 180.9160 | 182.7258 | 457.7942 | 475.1028 |
| Depth | 178.7800 | 181.3528 | 450.5535 | 474.4389 |
| NoMoves | 179.2911 | 181.6139 | 459.0179 | 474.2086 |
| NoHealth | 178.7151 | 181.7365 | 449.3752 | 475.0770 |
| Roster | 178.7196 | 181.1719 | 447.6109 | 472.9644 |
| Blend | 178.7800 | 181.3528 | 450.2784 | 471.8001 |
| Persistence | 179.9012 | 181.1142 | 454.5501 | 464.3320 |
| Rotation without morning reports | 179.7445 | 181.3590 | 453.9379 | 468.8886 |
| Persistence without morning reports | 179.9821 | 181.4340 | 454.0126 | 464.6306 |

Morning reports changed 278 weekly and 58 four-week Rotation forecasts in 2025–26. Persistence changed 285 and 60 because a different prior gap can affect a later choice. Both improved test RMSE by less than 0.2% at each horizon. Both lost ground at four weeks in 2024–25 validation. Rotation's four-week test MAE also rose from 372.38 to 372.45 points.

This is a proxy using archived NBA reports and historical starting roles. It does not measure a live vendor's publication delay, player matching or announced starting fives. The test season was already inspected. Retain the daily benchmark and collect prospective evidence. These errors say nothing about executable returns.

Run `python3 src/persistence.py --availability` with the pinned private inputs below to print all RMSE, MAE, bias and change counts.

## Reproduction and trading decision

`make verify` re-scores the archived predictions against the original checksummed inputs and verifies the public summary. `python3 src/rotation_study.py` prints the model scores and date resampling ranges. The [public summary](../web/rotation.json) includes the calendar and pairwise checks. A full fit also needs the pinned private raw captures. Run `python3 src/player_boxes.py` with the original release files, then `Rscript --vanilla scripts/injury_history.R` with the six original injury_report_YEAR.rds files (ending years 2022–27) in private/. The reference environment used R 4.6 and dplyr. Run `python3 src/rotation_study.py --build` to regenerate the rows and `python3 src/rotation_forward.py` to check the sealed projection. Revised upstream releases can fail the hash checks. The repo retains team-level outputs, with raw player and injury records kept private.

The [December 21 comparison](FORWARD.md) reuses the earlier cutoff to avoid giving Rotation extra games. It is a single prospective comparison. Rotation does not refresh daily. To evaluate a trading rule, first match the exact instrument, listing and fixing with permitted time-stamped bids, asks, size and official outcomes. Freeze selection, costs, abstention and risk limits before testing. Compare net outcomes including spread, fees, slippage and losses, as described in the [paper protocol](PAPER.md). An accurate forecast of a widely expected gain can still be overpriced. No simulated fills or return estimates entered this study.
