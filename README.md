# Courtline

[Open the NBA futures research desk](https://cme-nba-trading.pages.dev/) · [Forward test](https://cme-nba-trading.pages.dev/#forward) · [Backtest](https://cme-nba-trading.pages.dev/#backtest) · [Research](https://cme-nba-trading.pages.dev/research)

Courtline estimates how much each NBA team could contribute to its performance index from scheduled regular-season games. Compare 30 teams, inspect the game-by-game arithmetic and test what a hypothetical contract would be worth after costs. **No verified positive-EV trade, investment return or live trading connection exists.**

## What to inspect

[Read the economics and forecast review](RESEARCH.md) or [compare two fixing dates](https://cme-nba-trading.pages.dev/#calendar). The calendar uses the latest issued basketball projections. It makes no claims about whether a contract is listed or executable. The Daily model comparison orders all 30 teams by the absolute gap between Paired and Adjusted.

Open [Index checks](https://cme-nba-trading.pages.dev/#checks) to inspect reconstructed closes for all 30 teams. [The comparison protocol](RECONCILIATION.md) explains the pending NBA data license, the Cup Final adjustment and private discrepancy alerts. No official comparisons are available yet.

1. Open **Daily** for the latest seven- and 28-day forecasts and paper coverage. The first issue used 414 current-season finals through December 19, 2026. [The daily job](DAILY.md) saves missing quotes without simulated fills. See [the access review](DATA_ACCESS.md), [paper rules](PAPER.md) and [NBA source checks](NBA_SOURCES.md).
2. Select a team in **Archive**. Inspect the projected change, range, schedule, game history and [drivers of each team's fluctuations](TEAMS.md). This retrospective snapshot uses games through December 18, 2026.
3. **Test a price** on the archive with hypothetical or permitted inputs. Use an all-in fee in dollars and total slippage beyond the quoted side in points. One point is worth $0.10 for a Micro or $10 for a standard. The calculator reports both sides, the strict whole-point thresholds and, where calibrated, uncertainty. No values are sent to a server.
4. The two standard windows are hypothetical. The dated scenario sums only games scheduled before the chosen date, assuming all make the morning fixing. Confirm the instrument, dates, methodology, pending corrections, starting level and awards separately. The independent fixing option bypasses the game model. None of these modes verifies a trade or models forced liquidation.
5. **Forward** shows separate forecasts frozen on December 20 before the December 21 start. They have a two-day input gap. No outcomes are available yet. See the [scoring protocol](FORWARD.md).

## Evidence

| Game-contribution forecast | Test blocks | Flat RMSE | Paired RMSE | Approximate 80% range coverage |
| --- | ---: | ---: | ---: | ---: |
| 7 days | 24 | 229.52 | 186.64 | 79.7% |
| 28 days | 6 | 663.39 | 488.32 | 78.9% |

The unit is points. The Paired model won 2024–25 validation at each horizon before the 2025–26 check. Test forecasts share games and teams. Final schedules and revised statistics introduce hindsight. The retrospective game model omits injuries, roster news, playoffs, the Cup final and qualification and title awards. It does not reconstruct published closes. Pricing a real contract also requires permissioned data and a separately verified fixing.

- [Rules and formula](MECHANICS.md) and [market economics](MARKETS.md) cover index mechanics, contract definitions, surprise versus expected performance, short and long horizons, fees, liquidity and access restrictions.
- [Protocol](SPEC.md), [results](STUDY.md), [1,800 validation and test rows](windows.csv) and [data sensitivity](SENSITIVITY.md) document four models, two time splits and three corrected input checks.
- [Private replay](REPLAY.md) checks dated instrument definitions, timing, depth, net outcomes and stresses for one contract per opportunity. It has only been exercised with synthetic market records. On December 20, 2026 no launch contract had reached scheduled expiry and no reusable historical book was available.
- [Project checkpoint](STATUS.md) records verification and unresolved work.

## Reproducibility

The [Cloudflare job](DAILY.md) runs independently of the Mac. [Job status and next alarm](https://cme-nba-trading.pages.dev/status.json) · [Compare two teams](https://cme-nba-trading.pages.dev/?team=NYK&peer=BOS&range=season#daily). Cloudflare Pages serves the interface and four public JSON routes. There is no paid API, order endpoint, analytics SDK or brokerage integration.

The verification commands below document the completed checks. Python needs NumPy as listed in [requirements.txt](requirements.txt). The browser smoke test uses Playwright with an installed Chrome. The site itself has no build dependency.

```sh
python3 -m unittest
python3 reproduce.py
python3 forward.py verify
node --test test_*.mjs
Rscript --vanilla test_nba_sources.R
node check_web.cjs https://cme-nba-trading.pages.dev/
node check_trend.cjs https://cme-nba-trading.pages.dev/
```

The offline check uses the [normalized archive](basketball.json.gz). [SportsDataverse](https://github.com/sportsdataverse/sportsdataverse-data) data is adapted under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Sources and hashes](sources.json) identify the inputs. [Import](ingest.py) fetches missing public releases to the ignored local cache, where revisions can differ from the freeze. Keep market records, credentials, raw downloads and broker exports out of version control and the deployed directory.
