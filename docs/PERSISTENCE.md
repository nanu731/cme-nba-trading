# Should a repeated forecast gap change the estimate?

**Keep Paired for daily forecasts and the scanner.** A rule that gave more weight to the player forecast when the same disagreement continued reduced four-week error by **0.94%** against Rotation in 2025–26. Weekly error rose **0.04%**. In 2024–25, Rotation beat the rule at both horizons. The rule fails the [test specified before this replay](SPEC.md#investor-research--decision-before-replay).

## What changed

Paired estimates team strength. Rotation estimates player contributions. For each team, subtract Paired from Rotation on the same forecast date. If Rotation was above Paired on both this and the previous forecast, use Rotation alone. Do the same when Rotation was below Paired twice. Otherwise average the two. The first forecast each season gets the average. A tie breaks the run. Seven-day forecasts look back one week and 28-day forecasts look back four weeks.

We call this rule **Persistence**. The target is the sum of [regular-season game contributions](MECHANICS.md) to a team's index over the next 7 or 28 calendar days. Each season covers the same 168 days at both horizons, with 30 teams at 24 weekly starts and six four-week starts. That gives 720 and 180 team forecasts over 1,175 games in 2024–25 and 1,177 in 2025–26. The two horizons reuse the same games.

All outcomes were familiar before this exploratory comparison. We used the archived forecasts unchanged. The underlying studies use schedules as played and corrected statistics. Repeated disagreements can reflect opponents and game counts as well as player information.

## When did averaging help?

Root mean squared error (RMSE) measures misses in index points and gives larger misses more weight. Lower is better. These are the 2025–26 results.

| Horizon and gap | Team forecasts | Paired | Rotation | Equal mix | Persistence |
| --- | ---: | ---: | ---: | ---: | ---: |
| 7 days, first start | 30 | 196.37 | 198.10 | 196.42 | 196.42 |
| 7 days, same sign | 518 | 187.17 | 180.00 | 182.25 | 180.00 |
| 7 days, changed sign | 172 | 183.27 | 181.05 | 181.67 | 181.67 |
| 28 days, first start | 30 | 615.13 | 641.79 | 625.62 | 625.62 |
| 28 days, same sign | 108 | 462.58 | 415.34 | 435.17 | 415.34 |
| 28 days, changed sign | 42 | 448.80 | 451.45 | 448.17 | 448.17 |

Persistence and Rotation make identical forecasts when the gap continues. The improvement over Rotation comes entirely from averaging on other dates. On the first four-week forecast alone, averaging saved 16.17 points of RMSE. After excluding that opening period, the season's four-week advantage fell from 4.40 points to **0.97**. For the 42 reversals, averaging saved 3.28 points. In the earlier season, averaging raised error from 378.54 to 380.65 across 45 four-week reversals.

## Matched scores

Validation refers to 2024–25. The other columns show 2025–26 test performance. Mean absolute error (MAE) counts each point missed equally. Bias averages forecast minus actual, so a negative value means the forecast was low on average.

| Model | 7d validation RMSE | 7d RMSE | 7d MAE | 7d bias | 28d validation RMSE | 28d RMSE | 28d MAE | 28d bias |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Persistence | 179.90 | 181.11 | 148.12 | −1.01 | 454.55 | 464.33 | 371.62 | −6.36 |
| Rotation | 179.63 | 181.04 | 147.95 | −1.04 | 454.10 | 468.73 | 372.45 | −7.77 |
| Paired | 184.53 | 186.64 | 152.01 | −2.46 | 469.07 | 488.32 | 397.51 | −9.98 |
| Equal mix | 180.92 | 182.73 | 149.28 | −1.75 | 457.79 | 475.10 | 381.32 | −8.88 |
| Zero change | 225.52 | 229.52 | 183.73 | +17.35 | 639.23 | 663.39 | 537.73 | +69.38 |
| League drift | 224.51 | 228.71 | 184.13 | −2.46 | 634.09 | 659.32 | 540.84 | −9.98 |
| Trailing 20 games | 201.52 | 203.69 | 163.81 | +0.29 | 520.28 | 554.02 | 434.16 | +6.75 |
| Adjusted | 185.48 | 187.56 | 153.19 | −2.41 | 471.42 | 490.00 | 397.50 | −9.81 |
| Rotation without reports | 179.91 | 181.23 | 148.17 | −1.00 | 454.47 | 468.88 | 372.49 | −7.51 |
| Rotation without matchup interactions | 179.20 | 181.19 | 148.26 | −1.12 | 452.23 | 468.16 | 371.92 | −8.08 |
| Roster | 178.72 | 181.17 | 148.08 | −1.11 | 447.61 | 472.96 | 377.74 | −8.28 |
| Depth | 178.78 | 181.35 | 147.71 | −1.16 | 450.55 | 474.44 | 379.55 | −7.01 |
| Depth without roster updates | 179.29 | 181.61 | 147.75 | −0.99 | 459.02 | 474.21 | 377.67 | −7.01 |
| Depth without reports | 178.72 | 181.74 | 148.07 | −1.04 | 449.38 | 475.08 | 380.10 | −6.81 |
| Depth and Rotation mix | 178.78 | 181.35 | 147.71 | −1.16 | 450.28 | 471.80 | 376.47 | −7.20 |

The [Rotation study](ROTATION.md) selected Paired for its team mix and Rotation for its wider mix. The [Depth study](DEPTH.md) selected 100% Depth at seven days and 75% Depth at 28 days. We kept those choices. Persistence beat the equal mix twice and had the lowest test RMSE at 28 days. The decision required at least 1% less test RMSE than **each** parent at **both** horizons, plus lower error in both seasons and after every omission. Scoring used unrounded values.

## Did one stretch or team decide the outcome?

Each cell shows RMSE in index points. Every four-week period includes 120 weekly and 30 four-week forecasts. The six periods span October 21, 2025 through April 6, 2026.

| Period starting | 7d Paired | 7d Rotation | 7d Persistence | 28d Paired | 28d Rotation | 28d Persistence |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Oct 21 | 192.26 | 189.42 | 188.93 | 615.13 | 641.79 | 625.62 |
| Nov 18 | 172.81 | 181.82 | 181.08 | 421.48 | 436.07 | 433.47 |
| Dec 16 | 188.90 | 189.40 | 189.33 | 429.50 | 427.63 | 425.51 |
| Jan 13 | 187.56 | 182.88 | 183.00 | 411.99 | 381.18 | 377.42 |
| Feb 10 | 180.83 | 171.26 | 172.07 | 415.80 | 380.97 | 377.32 |
| Mar 10 | 196.49 | 170.48 | 171.44 | 589.57 | 492.85 | 498.45 |

We rescored after dropping one period or one team's rows at a time, keeping the original forecasts intact. Opponents retained their own rows. Each cell below shows how often Persistence beat Rotation. It beat Paired in every omission in both seasons.

| Omitted from scoring | 7d validation | 7d test | 28d validation | 28d test |
| --- | ---: | ---: | ---: | ---: |
| One four-week period | 0/6 | 2/6 | 1/6 | 6/6 |
| One team | 0/30 | 2/30 | 2/30 | 30/30 |

## Both directions and the biggest gaps

Higher means Rotation forecast more index points than Paired. Lower means fewer. Each date's largest gap is the single largest absolute difference among all 30 teams. There were no ties. The table reports test RMSE.

| 2025–26 sample | Count | Paired | Rotation | Equal mix | Persistence |
| --- | ---: | ---: | ---: | ---: | ---: |
| 7d higher | 392 | 187.05 | 181.94 | 183.52 | 182.05 |
| 7d lower | 328 | 186.15 | 179.96 | 181.77 | 179.99 |
| 7d largest | 24 | 220.73 | 206.14 | 207.58 | 206.44 |
| 7d largest, higher | 4 | 264.09 | 230.89 | 244.38 | 222.28 |
| 7d largest, lower | 20 | 210.99 | 200.83 | 199.41 | 203.13 |
| 28d higher | 102 | 489.73 | 474.46 | 479.32 | 469.86 |
| 28d lower | 78 | 486.46 | 461.13 | 469.53 | 457.00 |
| 28d largest | 6 | 550.69 | 609.53 | 561.35 | 549.74 |
| 28d largest, higher | 3 | 733.69 | 858.54 | 788.45 | 773.60 |
| 28d largest, lower | 3 | 261.18 | 77.27 | 92.51 | 77.27 |

Indiana accounted for **5 of 24** weekly and **2 of 6** four-week extremes. Denver had four weekly extremes in a row. In validation New Orleans led both counts with five and two. The [earlier Paired and Adjusted comparison](RESEARCH.md#stage-3--an-experiment-on-all-30-teams) concentrated on Washington. The most prominent team depends on which two forecasts we compare. Repeated teams, shared games and tiny groups limit what the results can establish.

## Reproduction

`python3 src/persistence.py` checks the tracked [team](../data/windows.csv), [player](../data/rotation_windows.csv), [roster](../data/depth_windows.csv) and [game](../data/basketball.json.gz) inputs, then prints the full scores, every omission and each date's largest gap. The [tests](../tests/python/test_persistence.py) cover the lookback, season resets, direction changes, matched controls and decision threshold. No fitting, new data or price assumptions enter this replay. It leaves the [sealed forecasts](FORWARD.md) unchanged and provides no evidence of returns.
