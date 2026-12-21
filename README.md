# Courtline

[Dashboard](https://cme-nba-trading.pages.dev/) · [Compare two teams](https://cme-nba-trading.pages.dev/?team=NYK&peer=BOS&range=season#daily) · [Research](https://cme-nba-trading.pages.dev/research) · [Job status](https://cme-nba-trading.pages.dev/status.json)

Courtline forecasts how regular-season games could change the FutureSports performance index for each NBA team over 7 and 28 days. It reconstructs daily levels from box scores and records forecasts before games begin.

**Research only.** The chart shows an estimated index in points. It has no live futures prices. Without authorized quotes, the paper journal records a gap for each team and leaves profit and loss unknown. Courtline cannot place orders.

See [the Tuesday cutoff and missing-game retest](docs/DAILY.md#profit-audit-follow-up) and the [live coverage checks](https://cme-nba-trading.pages.dev/#forward). Read the [profit audit](https://cme-nba-trading.pages.dev/audit) or its [400-word explanation](https://cme-nba-trading.pages.dev/audit#simple). The [weight study](docs/DAILY.md#weights-after-the-first-game) found no new full-sample winner. Forward tracks the original two splices on all eligible starts and on a separate set of non-overlapping dates.

## Reviewing the code

Start with [the daily job](worker/cloud_job.mjs). It collects completed games, freezes the forecasts and hands them to [the forward test](worker/cloud_trial.mjs). The [daily protocol](docs/DAILY.md) explains which results count. For the current release and open questions, see [the project checkpoint](STATUS.md).

| Folder | What lives here |
| --- | --- |
| [worker/](worker/) | Cloudflare scheduler, daily models, index checks and scoring |
| [src/](src/) | Python models, historical studies, data preparation and deployment tools |
| [web/](web/) | Public dashboard, browser calculations and published snapshots |
| [scripts/](scripts/) | R source checks, Market replay and paper trading tools |
| [data/](data/) | Frozen inputs, dated forecasts and backtest results |
| [tests/](tests/) | [Python](tests/python/), [Node.js](tests/node/), [R](tests/r/) and [browser](tests/browser/) checks |
| [docs/](docs/) | Research, operating procedures, model comparisons and [investor studies](docs/investors/) |

Run the commands below from the repository root. Keep local captures and journals in the ignored `private/` directory.

## Read the dashboard

- [Daily](https://cme-nba-trading.pages.dev/#daily) pairs the selected team's history with its forecast. The chart controls look back. The 7-day and 28-day buttons at the top look ahead.
- [Scanner](https://cme-nba-trading.pages.dev/#scanner) ranks all teams with a bid, ask and explicit costs for one fixing. Switch between 1–7 and 8–28 days, then sort by long, short or the better side. Select a team to see the [historical range by games remaining](docs/RANGES.md), then enter costs and a quote for the break-even pace, both sides of a miss and a warning when opposing positions repeat a shared risk. The [investor research](docs/investors/INVESTORS.md) explains the assumptions.
- [Index checks](https://cme-nba-trading.pages.dev/#checks) show the arithmetic behind each estimate and whether an official comparison is possible. [Calendar](https://cme-nba-trading.pages.dev/#calendar) isolates the games between two hypothetical settlement dates.
- [Archive](https://cme-nba-trading.pages.dev/#outlook) includes the price calculator. A buyer pays the ask and a seller receives the bid. The calculator uses the entered costs and slippage. Each point is worth $0.10 on a Micro or $10 on a standard contract.
- [Market](docs/DAILY.md#market-forward-test) revises today’s scheduled game using a saved pregame moneyline. [Forward](https://cme-nba-trading.pages.dev/#forward) tracks it separately from the morning trial. [Matched games](data/market_windows.csv) include the gaps.
- [Market with player models](docs/DAILY.md#market-with-player-models) compares six combinations against the original 22 forecasts. [Backtest](https://cme-nba-trading.pages.dev/#backtest) shows how the ranking changes across dates. The Worker saves fresh comparisons for both teams when all inputs arrive.
- [Matchup](docs/DAILY.md#matchup-weights) tests game-specific opening weights against all 28 prior forecasts and two fixed rules. [Compare seven days](https://cme-nba-trading.pages.dev/?forecast=7#backtest) or [28 days](https://cme-nba-trading.pages.dev/?forecast=28#backtest). Lower error is better.
- [Backtest](https://cme-nba-trading.pages.dev/#backtest) compares player and team forecasts, including [rosters, minutes and recent trades](docs/DEPTH.md) across six four-week periods. [Forward](https://cme-nba-trading.pages.dev/#forward) shows the [daily three-model trial](docs/DAILY.md#rolling-forward-test) for all 30 teams and separately pairs the 60 sealed Rotation forecasts with the original Paired predictions made before play.

## Verify a checkout

The core checks run offline with Python, NumPy, Node.js and Make. The reference environment uses Python 3.13, NumPy 2.3.5 and Node.js 24. The web interface uses native JavaScript modules and SVG. No frontend build or Cloudflare credentials are needed.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt numpy==2.3.5
make verify
```

Use `make test` for just the Python and Node tests. `make verify` also runs [offline reproduction](src/reproduce.py) from the [tracked archive](data/basketball.json.gz). It checks the input hash, cloud model seed, historical results, team report and frozen forward forecasts. Numerical libraries can produce byte differences across platforms. Investigate differences before regenerating any artifact.

For a local preview, serve the checked-in snapshots with `python3 -m http.server 8739 --bind 127.0.0.1 --directory web` and open [localhost](http://127.0.0.1:8739/). The preview uses the saved issue. The hosted dashboard reads the latest cloud run.

| Optional check | Requirements | Command |
| --- | --- | --- |
| Basketball source consistency | R with dplyr | `Rscript --vanilla tests/r/test_nba_sources.R` |
| Injury report cutoff and identity checks | R with dplyr | `Rscript --vanilla tests/r/test_injury_history.R` |
| Navigation, prices and logo fallbacks | Playwright, Chrome, local preview, network access to ESPN | `node tests/browser/check_web.cjs` |
| Chart values, comparison and keyboard navigation | Playwright, Chrome and local preview | `node tests/browser/check_trend.cjs` |

## System overview

| Component | Entry points | Responsibility |
| --- | --- | --- |
| Collection | [cloud_data.mjs](worker/cloud_data.mjs) | Match schedules and team boxes, validate final scores and reject incomplete games |
| Market | [Input checks](worker/cloud_market.mjs), [trial](worker/cloud_market_trial.mjs), [controls](src/market_history.py), [replay](scripts/market_replay.mjs) | Compare pregame probabilities on the same team windows |
| Market with player models | [Replay](src/blend_study.py), [frozen fits](src/depth_seed.py), [live minutes](worker/cloud_depth.mjs), [results](web/blends.json) | Test equal weighting and replacing the opening game |
| Matchup | [Replay](src/matchup_study.py), [live calculation](worker/cloud_market_trial.mjs), [results](web/matchup.json), [parity checks](tests/node/test_matchup.mjs) | Test how much of the opening forecast to give Market |
| Later-game weights | [Optimizer](src/optimized_study.py), [results](web/optimized.json), [audit calculations](src/forecast_audit.py), [report](web/audit.html) | Fix the opener and test the remaining shares and concentration risk |
| Forecasts | [cloud_model.mjs](worker/cloud_model.mjs), [cloud_model_seed.py](src/cloud_model_seed.py) | Combine frozen prior seasons with current games and estimate uncertainty |
| Evaluation | [cloud_score.mjs](worker/cloud_score.mjs), [cloud_index.mjs](worker/cloud_index.mjs) | Score closed windows and check reconstructed levels against licensed releases when available |
| Manual scenarios | [scanner.mjs](web/scanner.mjs), [scan-view.mjs](web/scan-view.mjs), [pricing.mjs](web/pricing.mjs) | Match the forecast to the reconstructed close, estimate both sides through fixing and keep quotes in page memory only |
| Scheduling and storage | [cloud_worker.mjs](worker/cloud_worker.mjs), [cloud_job.mjs](worker/cloud_job.mjs) | Schedule alarms and preserve dated issues, checks and the private paper journal in SQLite |
| Delivery | [web](web/), [pages_mcp.py](src/pages_mcp.py) | Serve the static site and five public JSON routes through Cloudflare Pages |
| Reference implementation | [daily.py](src/daily.py), [forecast.py](src/forecast.py), [study.py](src/study.py) | Reproduce the historical experiment and check the JavaScript model |
| Player research | [rotation.py](src/rotation.py), [rotation_study.py](src/rotation_study.py), [rotation_forward.py](src/rotation_forward.py) | Project minutes and lineup matchups, compare forecasts and verify the separate player issue |
| Roster research | [depth.py](src/depth.py), [depth_study.py](src/depth_study.py), [depth_score.py](src/depth_score.py) | Estimate participation and minutes, then measure the impact of roster changes across the season |

See [operations](docs/DAILY.md) for the alarm schedule and recovery behavior. The production job runs independently of the Mac. The [standalone replay](docs/REPLAY.md) and [paper rules](docs/PAPER.md) document what additional market data and permissions a trading study would require.

## Historical results

The 2024–25 validation season selected Paired. The table shows its 2025–26 results against a forecast of zero change. Lower root mean squared error (RMSE) means smaller misses in index points, with larger misses weighted more heavily.

| Game-contribution forecast | Test blocks | Flat RMSE | Paired RMSE | Approximate 80% range coverage |
| --- | ---: | ---: | ---: | ---: |
| 7 days | 24 | 229.52 | 186.64 | 79.7% |
| 28 days | 6 | 663.39 | 488.32 | 78.9% |

The separate [Rotation study](docs/ROTATION.md) tested 15 combinations of three models. Rotation alone reduced 2025–26 test RMSE to 181.04 and 468.73. Most of the improvement came in the final four weeks. This was a retrospective experiment on a season we had seen. Daily and the scanner still use Paired while both models face a new [forward test](docs/FORWARD.md).

The [Depth follow-up](docs/DEPTH.md) reduced misplaced minutes by 9.64% at seven days and 9.98% at 28 days. Index RMSE rose to 181.35 and 474.44. Neither horizon passed the consistency checks. The original forecasts remain in place.

These results measure game contributions. Teams share games, and historical schedules and corrected statistics introduce hindsight. Paired excludes injuries. Both models exclude playoffs and milestone awards. The [economic review](docs/RESEARCH.md) explains why forecast accuracy alone cannot establish a trading edge.

- **Methods** · [Protocol](docs/SPEC.md) · [Scoring rules](docs/MECHANICS.md) · [Contract economics](docs/MARKETS.md) · [Team profiles](docs/TEAMS.md)
- **Evidence** · [Study](docs/STUDY.md) · [Window data](data/windows.csv) · [Sensitivity](docs/SENSITIVITY.md) · [Forward test](docs/FORWARD.md)
- **Investor studies** · [Conclusions and sources](docs/investors/INVESTORS.md) · [Testing when to combine forecasts](docs/PERSISTENCE.md) · [Scanner calibration](docs/RANGES.md)
- **Data quality** · [Basketball sources](docs/NBA_SOURCES.md) · [Official index checks](docs/RECONCILIATION.md) · [Quote permissions](docs/DATA_ACCESS.md) · [Project history](STATUS.md)

## Data and licensing

The code is [MIT licensed](LICENSE). The [source manifest](data/sources.json) records the [SportsDataverse](https://github.com/sportsdataverse/sportsdataverse-data) inputs adapted under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Team marks load from ESPN and belong to their respective owners. Keep credentials, raw downloads, licensed data and account records outside Git and the public site.
