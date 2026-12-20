# Courtline

[Dashboard](https://cme-nba-trading.pages.dev/) · [Compare two teams](https://cme-nba-trading.pages.dev/?team=NYK&peer=BOS&range=season#daily) · [Research](https://cme-nba-trading.pages.dev/research) · [Job status](https://cme-nba-trading.pages.dev/status.json)

Courtline forecasts how regular-season games could change the FutureSports performance index for each NBA team over 7 and 28 days. It reconstructs daily levels from box scores and records forecasts before games begin.

**Research only.** The chart shows an estimated index in points. It has no live futures prices. Without authorized quotes, the paper journal records a gap for each team and leaves profit and loss unknown. Courtline cannot place orders.

## Read the dashboard

- [Daily](https://cme-nba-trading.pages.dev/#daily) pairs the selected team's history with its forecast. The chart controls look back. The 7-day and 28-day buttons at the top look ahead.
- [Scanner](https://cme-nba-trading.pages.dev/#scanner) ranks all teams with a bid, ask and explicit costs for one fixing. Switch between 1–7 and 8–28 days, then sort by long, short or the better side. Select a team to see the [historical range by games remaining](RANGES.md), then enter costs and a quote for the break-even pace, both sides of a miss and a warning when opposing positions repeat a shared risk. The [investor research](INVESTORS.md) explains the assumptions.
- [Index checks](https://cme-nba-trading.pages.dev/#checks) show the arithmetic behind each estimate and whether an official comparison is possible. [Calendar](https://cme-nba-trading.pages.dev/#calendar) isolates the games between two hypothetical settlement dates.
- [Archive](https://cme-nba-trading.pages.dev/#outlook) includes the price calculator. A buyer pays the ask and a seller receives the bid. The calculator uses the entered costs and slippage. Each point is worth $0.10 on a Micro or $10 on a standard contract.
- [Backtest](https://cme-nba-trading.pages.dev/#backtest) compares player and team forecasts, including [rosters, minutes and recent trades](DEPTH.md) across six four-week periods. [Forward](https://cme-nba-trading.pages.dev/#forward) shows the [daily three-model trial](DAILY.md#rolling-forward-test) for all 30 teams and separately pairs the 60 sealed Rotation forecasts with the original Paired predictions made before play.

## Verify a checkout

The core checks run offline with Python, NumPy, Node.js and Make. The reference environment uses Python 3.13, NumPy 2.3.5 and Node.js 24. The web interface uses native JavaScript modules and SVG. No frontend build or Cloudflare credentials are needed.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt numpy==2.3.5
make verify
```

Use `make test` for just the Python and Node tests. `make verify` also runs [offline reproduction](reproduce.py) from the [tracked archive](basketball.json.gz). It checks the input hash, cloud model seed, historical results, team report and frozen forward forecasts. Numerical libraries can produce byte differences across platforms. Investigate differences before regenerating any artifact.

For a local preview, serve the checked-in snapshots with `python3 -m http.server 8739 --bind 127.0.0.1 --directory web` and open [localhost](http://127.0.0.1:8739/). The preview uses the saved issue. The hosted dashboard reads the latest cloud run.

| Optional check | Requirements | Command |
| --- | --- | --- |
| Basketball source consistency | R with dplyr | `Rscript --vanilla test_nba_sources.R` |
| Injury report cutoff and identity checks | R with dplyr | `Rscript --vanilla test_injury_history.R` |
| Navigation, prices and logo fallbacks | Playwright, Chrome, local preview, network access to ESPN | `node check_web.cjs` |
| Chart values, comparison and keyboard navigation | Playwright, Chrome and local preview | `node check_trend.cjs` |

## System overview

| Component | Entry points | Responsibility |
| --- | --- | --- |
| Collection | [cloud_data.mjs](cloud_data.mjs) | Match schedules and team boxes, validate final scores and reject incomplete games |
| Forecasts | [cloud_model.mjs](cloud_model.mjs), [cloud_model_seed.py](cloud_model_seed.py) | Combine frozen prior seasons with current games and estimate uncertainty |
| Evaluation | [cloud_score.mjs](cloud_score.mjs), [cloud_index.mjs](cloud_index.mjs) | Score closed windows and check reconstructed levels against licensed releases when available |
| Manual scenarios | [scanner.mjs](web/scanner.mjs), [scan-view.mjs](web/scan-view.mjs), [pricing.mjs](web/pricing.mjs) | Match the forecast to the reconstructed close, estimate both sides through fixing and keep quotes in page memory only |
| Scheduling and storage | [cloud_worker.mjs](cloud_worker.mjs), [cloud_job.mjs](cloud_job.mjs) | Schedule alarms and preserve dated issues, checks and the private paper journal in SQLite |
| Delivery | [web](web/), [pages_mcp.py](pages_mcp.py) | Serve the static site and five public JSON routes through Cloudflare Pages |
| Reference implementation | [daily.py](daily.py), [forecast.py](forecast.py), [study.py](study.py) | Reproduce the historical experiment and check the JavaScript model |
| Player research | [rotation.py](rotation.py), [rotation_study.py](rotation_study.py), [rotation_forward.py](rotation_forward.py) | Project minutes and lineup matchups, compare forecasts and verify the separate player issue |
| Roster research | [depth.py](depth.py), [depth_study.py](depth_study.py), [depth_score.py](depth_score.py) | Estimate participation and minutes, then measure the impact of roster changes across the season |

See [operations](DAILY.md) for the alarm schedule and recovery behavior. The production job runs independently of the Mac. The [standalone replay](REPLAY.md) and [paper rules](PAPER.md) document what additional market data and permissions a trading study would require.

## Historical results

The 2024–25 validation season selected Paired. The table shows its 2025–26 results against a forecast of zero change. Lower root mean squared error (RMSE) means smaller misses in index points, with larger misses weighted more heavily.

| Game-contribution forecast | Test blocks | Flat RMSE | Paired RMSE | Approximate 80% range coverage |
| --- | ---: | ---: | ---: | ---: |
| 7 days | 24 | 229.52 | 186.64 | 79.7% |
| 28 days | 6 | 663.39 | 488.32 | 78.9% |

The separate [Rotation study](ROTATION.md) tested 15 combinations of three models. Rotation alone reduced 2025–26 test RMSE to 181.04 and 468.73. Most of the improvement came in the final four weeks. This was a retrospective experiment on a season we had seen. Daily and the scanner still use Paired while both models face a new [forward test](FORWARD.md).

The [Depth follow-up](DEPTH.md) reduced misplaced minutes by 9.64% at seven days and 9.98% at 28 days. Index RMSE rose to 181.35 and 474.44. Neither horizon passed the consistency checks. The original forecasts remain in place.

These results measure game contributions. Teams share games, and historical schedules and corrected statistics introduce hindsight. Paired excludes injuries. Both models exclude playoffs and milestone awards. The [economic review](RESEARCH.md) explains why forecast accuracy alone cannot establish a trading edge.

- **Methods** · [Protocol](SPEC.md) · [Scoring rules](MECHANICS.md) · [Contract economics](MARKETS.md) · [Team profiles](TEAMS.md)
- **Evidence** · [Study](STUDY.md) · [Window data](windows.csv) · [Sensitivity](SENSITIVITY.md) · [Forward test](FORWARD.md)
- **Investor studies** · [Conclusions and sources](INVESTORS.md) · [Testing when to combine forecasts](PERSISTENCE.md) · [Scanner calibration](RANGES.md)
- **Data quality** · [Basketball sources](NBA_SOURCES.md) · [Official index checks](RECONCILIATION.md) · [Quote permissions](DATA_ACCESS.md) · [Project history](STATUS.md)

## Data and licensing

The code is [MIT licensed](LICENSE). The [source manifest](sources.json) records the [SportsDataverse](https://github.com/sportsdataverse/sportsdataverse-data) inputs adapted under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Team marks load from ESPN and belong to their respective owners. Keep credentials, raw downloads, licensed data and account records outside Git and the public site.
