# How big a miss could erase the apparent advantage?

A one-game lead of 20 index points can disappear in a single quarter. The [scanner](https://cme-nba-trading.pages.dev/#scanner) uses **historical forecast misses with the same number of games left** to show the effect of a larger swing. We target the middle 80% of basketball outcomes. The range does not cover errors in the rebuilt starting level, missing games, rule changes, costs or fills. Larger misses are possible.

## Earlier season sets the endpoints

At each of the first 21 weekly origins of 2024–25, fit [Paired](../src/forecast.py) once using only prior game dates. For each team use the next 28 days of the realized schedule. At every game count reached, record cumulative actual minus predicted points. A team with four games contributes one example each to counts 1 through 4. A row never uses a later game's result. Use the 10th and 90th percentiles across teams with that count, subject to [minimum support](SPEC.md#investor-research--decision-before-replay). Do not interpolate at missing counts or add single-game quantiles. For a short, the high endpoint is the adverse one.

## Later season checks those same endpoints

Repeat with 2025–26. Inside counts include the endpoints. A lower [interval score](https://sites.stat.washington.edu/raftery/Research/PDF/Gneiting2007jasa.pdf) is better. Each observation costs the width of the interval plus ten times the distance outside it, all in index points. A very wide band can cover most outcomes and still score poorly.

| Games | Earlier rows | Starts | Low error | High error | Inside / later rows | Coverage | Width | Score |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 630 | 21 | -120.9 | 123.3 | 502/630 | 79.7% | 244.1 | 316.3 |
| 2 | 630 | 21 | -178.1 | 181.8 | 486/630 | 77.1% | 360.0 | 485.4 |
| 3 | 630 | 21 | -212.8 | 240.9 | 497/630 | 78.9% | 453.6 | 600.6 |
| 4 | 630 | 21 | -260.3 | 288.1 | 501/630 | 79.5% | 548.4 | 725.2 |
| 5 | 630 | 21 | -297.2 | 322.6 | 508/630 | 80.6% | 619.8 | 853.3 |
| 6 | 630 | 21 | -321.7 | 366.2 | 496/630 | 78.7% | 687.9 | 952.0 |
| 7 | 630 | 21 | -369.8 | 406.0 | 496/630 | 78.7% | 775.9 | 1049.8 |
| 8 | 630 | 21 | -395.1 | 434.9 | 493/630 | 78.3% | 829.9 | 1162.8 |
| 9 | 630 | 21 | -449.4 | 481.1 | 497/630 | 78.9% | 930.6 | 1286.6 |
| 10 | 630 | 21 | -485.1 | 519.8 | 499/624 | 80.0% | 1004.9 | 1373.9 |
| 11 | 612 | 21 | -506.6 | 538.2 | 465/602 | 77.2% | 1044.7 | 1492.1 |
| 12 | 516 | 21 | -537.2 | 597.6 | 387/514 | 75.3% | 1134.8 | 1615.0 |
| 13 | 384 | 21 | -572.8 | 603.8 | 283/381 | 74.3% | 1176.7 | 1782.2 |
| 14 | 241 | 13 | -630.1 | 634.0 | 196/271 | 72.3% | 1264.1 | 1894.0 |
| 15 | — | — | — | — | 99 unsupported | — | — | — |
| 16 | — | — | — | — | 11 unsupported | — | — | — |

The rows share teams, games and training history. The longest supported count comes from just 13 earlier starts. Matching by games left does not also match the opponent, information date, count of calendar days, team strength or the process for choosing a quote. We use corrected statistics and schedules reconstructed later. Nothing here measures market outcomes.

## Head-to-head comparison

Use original non-overlapping calendar windows on the **same supported teams** for every method. For each model in the scaled rows, divide its 2024–25 errors by the square root of games, take the same two percentiles for the horizon and multiply them by the square root of games in each test window. That gives Rotation its own calibration. All test windows were active. The count filter excludes 25 of 180 four-week forecasts for all methods below.

| Days | Scenario | Test rows | Coverage | Width | Score |
| ---: | --- | ---: | ---: | ---: | ---: |
| 7 | Paired scaled | 720 | 79.7% | 482.54 | 631.51 |
| 7 | Paired by count | 720 | 79.6% | 478.63 | 632.19 |
| 7 | Rotation scaled | 720 | 78.3% | 454.60 | 614.98 |
| 28 | Paired scaled | 155 | 79.4% | 1194.64 | 1605.96 |
| 28 | Paired by count | 155 | 76.8% | 1174.32 | 1600.63 |
| 28 | Rotation scaled | 155 | 80.0% | 1212.56 | 1578.34 |

Relative to scaled Paired, the game-count approach scored slightly worse at seven days and slightly better at 28. It missed too often at longer counts. Keep the original Daily bands. Use count scenarios only to illustrate what a miss would do to a specific fixing. The lower scores for Rotation support continued forward testing, subject to the same concentration and timing problems as the point forecasts.

[Replay code](../src/game_ranges.py) · [Published values](../web/ranges.mjs) · [Tests](../tests/python/test_game_ranges.py). The command `python3 src/game_ranges.py` checks the published table then prints complete scores. The project verification also regenerates the table from pinned inputs. The later season supplies only the displayed hit counts and denominators. It never sets the endpoints.
