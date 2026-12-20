# Daily research run

[Courtline](https://cme-nba-trading.pages.dev/#daily) publishes basketball forecasts and paper coverage. The job runs on the owner's Mac. It has no broker connection, trading capital, paid data service or order route. With no live data entitlement it logs one null quote per team per issue day. Those rows are coverage checks. They cannot identify listed contracts, market liquidity, trading returns or profitable trades.

## First issue

On December 20, 2026 at 05:15:27 UTC, Courtline froze 60 projections for 30 teams. They used 414 regular-season finals through December 19, including four games checked against final ESPN play logs while the season archive lagged. This first issue was started manually. The local scheduler published it, then reproduced the same journal and forecasts on retry. All 30 entries have reason `no_entitlement`. There are zero decisions or fills and the net dollar result is null.

## What runs

1. The user LaunchAgent `com.nanu731.courtline.daily` runs [the daily program](run_daily.py) at 10:15 a.m. and retries at 11:15 a.m. Mac local time, currently Eastern. The January 17 schedule includes a 10:05 a.m. attempt because the Manchester game starts at 10:30 a.m. The job requires a logged-in session, access to the internet and a working Cloudflare login for publication. Travel, sleep, shutdown, feed lag or connection problems can cause missed days. An old issue displays a stale warning.
2. [The collector](daily.py) checks game dates in Eastern time, the 82-game schedule for each team, paired boxes and prior finals. For missing recent finals it checks the matching ESPN summary, including the last play, score and venue. It rejects late issuance at or after the first scheduled tip. It saves a gap even if forecast preparation fails. It never backdates an issue.
3. The Paired model refits on the five original historical seasons and the current regular season through yesterday. It estimates regular-season game contributions over seven and 28 calendar days with approximate ranges from the original validation errors. A late-season display ends on the last scheduled regular-season day. The model omits postseason, awards, news and injuries. [The separate R checks](NBA_SOURCES.md) compare public play logs, boxes, possessions and injury coverage after the forecast. The two detected score conflicts are excluded from possession analysis.
4. [The paper journal](PAPER.md) saves the first check for the day, including skips. A retry can finish publication or add independently settled results, but cannot replace a check with a more favorable price. The [access review](DATA_ACCESS.md) found no verified zero-cost feed allowing automated capture and replay. There is no live streaming client installed. The private input reader stays inactive without an entitlement.
5. [Index checks](RECONCILIATION.md) reconstruct one close per team per day. The job checks any permitted normalized release files locally and flags every nonzero difference privately. Without permission it records gaps. A late publication can be picked up on a subsequent run. Access to the official NBA file is pending.
6. [The publisher](pages_mcp.py) uses the signed-in Cloudflare MCP server through the local Codex client, without a model turn. It sends a reviewed list of static assets, the public issue and up to seven dates of independent estimates and availability. Raw inputs, official levels, differences, credentials and the journal stay local. The job waits for the production deployment to succeed before recording its fingerprint. A change from pending to due can trigger a new publication. An identical retry skips redeployment. The repository's [first public issue](web/daily.json) is a reproducible snapshot. Daily runs do not push Git commits.

## Comparing forecasts

The December 20 issue at 05:15:27 UTC remains intact. The dashboard adds a companion calculation from the same verified inputs at 05:43:48 UTC, before the first scheduled tip at 20:00 UTC. Its challenger forecasts are excluded from scoring for the original issue. Public fixture fields are limited to date, opponent, venue and expected game contribution. The [calendar](https://cme-nba-trading.pages.dev/#calendar) compares two hypothetical dates under the assumption of on-time inclusion. The original public issue's Paired values and paper counts remain unchanged.

The next new daily issue freezes three challengers alongside Paired. Adjusted separates team and opponent effects, Form uses the trailing 20 games and Drift applies the historical weighted league rate to scheduled games. All use the same dates. The original 7- and 28-day endpoints remain unchanged. The [research report](RESEARCH.md) documents sensitivities and test limitations.

## Scoring

The first issue-day games can be checked on **December 21, 2026**. The seven- and 28-day windows close on **December 27, 2026** and **January 17, 2027** Eastern, after the respective final boxes arrive. The program checks for unscored complete windows on subsequent runs. It compares the original and observed schedules, including the preceding day for rest, designated home team, opponent and neutral flag. Changed schedules or missing evidence leave a window unresolved. A result records the original forecast and audit hashes, observation date and source hashes. These local checks flag changed files but cannot independently attest their original time of publication.

Issue-day checks use the first day's frozen matchup projections. They keep each side's realized scoring components, report MAE and RMSE for active teams and leave errors null on idle dates. The longer windows also report competing RMSE and score the 80% intervals on active teams. The [interval score](https://bpb-us-w2.wpmucdn.com/web.sas.upenn.edu/dist/e/242/files/2016/10/Eval-1zd98h7.pdf#page=10) is width plus ten times the distance outside the range, with no distance penalty inside. Lower is better.

For each complete window it saves team realizations, root mean squared error against a zero-change baseline, mean absolute error, bias, interval coverage and separate coverage for active teams. Overlapping dates and shared opponents make these observations dependent. Shortened season-end windows stay out of full-horizon scores. Forecasting ends April 11, 2027. April 12–14 are reserved for outstanding basketball scores and retries of the closing index checks. The separate [December 21 study](FORWARD.md) keeps its own dates and forecasts. Scoring files stay private pending review.

**Trading performance remains unmeasured.** A later authorized study would require executable bids and asks with size, exact instrument definitions, independently reconciled fixing inputs, fees, slippage and official settlements. [The replay](REPLAY.md) checks one-contract scenarios. A favorable forecast error alone cannot establish positive expected value after costs.

## Maintenance

| Location under `~/Library/Application Support/Courtline/` | Purpose |
| --- | --- |
| `revision.txt`, `daily.log`, `errors.log` | Installed source revision, run outcomes and failure details |
| `private/records/paper.jsonl` | Active append-only journal, including missing data |
| `private/records/checks-latest.json`, `private/records/checks/` | Latest private status and alerts, plus earlier distinct reports |
| `private/records/YYYY-MM-DD/` | Captured inputs, audit, forecast, integrity hashes, publication marker and supplemental checks |
| `private/records/YYYY-MM-DD/score-1.json`, `score-7.json`, `score-28.json` | Closed daily windows indexed by forecast start |
| `private/records/forward-7.json`, `forward-28.json` | Separate December 21 study results when eligible |

[The installer](install_daily.py) creates a new user-scoped installation from reviewed files, a prepared local R library, the initial records and a supplied Wrangler modules directory. It refuses to overwrite an installation. The installed job uses Python with NumPy, Node 24, R, the existing blake3-wasm module bundled with Wrangler 4.158.0 and the authenticated Cloudflare MCP server in Codex. Its schedule is in `~/Library/LaunchAgents/com.nanu731.courtline.daily.plist`. The app directory is private to the owner. The launcher's working copy is independent of the development checkout so a partial edit cannot become tomorrow's publication. Future releases must explicitly synchronize tested code and public assets and verify `revision.txt`. Keep the active journal and every dated capture intact. The ignored workspace copy is the initial capture only.
