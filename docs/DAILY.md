# Daily research run

[Courtline](https://cme-nba-trading.pages.dev/#daily) publishes basketball forecasts and paper coverage. The job runs on Cloudflare, independently of the Mac. [Inspect the live status](https://cme-nba-trading.pages.dev/status.json) for the last attempt and next alarm. It has no broker connection, trading capital, paid data service or order route. With no live data entitlement it logs one null quote per team per issue day. Those rows are coverage checks. They cannot identify listed contracts, market liquidity, trading returns or profitable trades.

## First issue

On December 20, 2026 at 05:15:27 UTC, Courtline froze 60 projections for 30 teams. They used 414 regular-season finals through December 19, including four games checked against final ESPN play logs while the season archive lagged. This first issue was started manually. The local scheduler published it, then reproduced the same journal and forecasts on retry. All 30 entries have reason `no_entitlement`. There are zero decisions or fills and the net dollar result is null.

## What runs

1. [The Worker](../worker/cloud_worker.mjs) uses a SQLite-backed Durable Object for the season. Its [alarm](https://developers.cloudflare.com/durable-objects/api/alarms/) schedules the following attempt before collection. The [calendar](../worker/cloud_job.mjs) targets 10:05, 10:15 and 11:15 a.m. Eastern, including the March daylight-saving change. A failed collection can trigger two additional attempts at two-minute intervals. A successful rerun uses the same captured games and original forecast.
2. [The collector](../worker/cloud_data.mjs) downloads the SportsDataverse ESPN schedule and team box releases and checks recent missing finals against ESPN game summaries. It validates 82 games per team, identity, score, shooting, turnovers, rebounds, schedule dates and the Cup Final. A missing final, unmatched game or late forecast leaves a gap. The separate [historical R source audit](NBA_SOURCES.md) remains available offline and supplies no inputs to the cloud job.
3. [The model](../worker/cloud_model.mjs) combines the [frozen prior-season statistics](../src/cloud_model_seed.py) with current-season games through yesterday. Paired, Adjusted, Form and Drift use the same forecast dates. The 80% ranges use historical validation errors. At the first scheduled tip, new issuance for that day closes. A frozen issue can still be checked later.
4. [The paper journal](PAPER.md) preserves the first null-quote batch per day. [Index comparisons](RECONCILIATION.md) rebuild the season and check for authorized private data. No licensed NBA file has arrived. There is no market-data subscription, order route or public write endpoint.
5. [The scoring engine](../worker/cloud_score.mjs) checks closed windows against the original schedule. SQLite commits each successful issue, gap coverage, reports and dashboard data together. A failed attempt preserves the previous successful dashboard and records its stage under [status](https://cme-nba-trading.pages.dev/status.json).
6. [Cloudflare Pages MCP](../src/pages_mcp.py) publishes the static interface and a function that forwards five public paths to the Worker. The paths are `/daily.json`, `/trend.json`, `/checks.json`, `/trial.json` and `/status.json`. No daily build, Git push, Mac or ongoing Codex login is required. The dashboard shows the last run and next alarm in Eastern time. Any old issue retains its original date.

## Rolling forward test

From December 21, 2026 the [Forward page](https://cme-nba-trading.pages.dev/#forward) reads [trial.json](https://cme-nba-trading.pages.dev/trial.json). Each available start has 30 teams and three forecasts for each full 7- or 28-day window. Daily and Scanner still use Paired. The December 21 frozen comparison below has a different information cutoff and remains separate.

- [Rotation](../worker/cloud_rotation.mjs) uses the December 18 fit, including fixed player effects. Rebuilding its private seed requires the original [Rotation captures](ROTATION.md) and `python3 src/rotation_seed.py` before packaging. Cloudflare needs no Python installation. It recomputes recent minutes, starters, last team observed, continuity and production from [NBA player boxes](../worker/cloud_players.mjs) and applies the current schedule, venue and rest. The fit stays fixed while the inputs change. Player IDs and raw boxes stay off the public routes.
- The player feed may trail team results by one day. Use a common complete cutoff across the league and show it on Forward. A larger gap or failed check withholds the three-model issue. The scheduled attempts can recover before tip. Paired and the journal commit independently first.
- [Persistence](../worker/cloud_trial.mjs) compares Rotation minus Paired with the same team's gap exactly 7 or 28 days earlier. If both have the same strict sign it uses Rotation. Otherwise it averages the two, including at startup or after a missing prior date. Using yesterday's overlapping window would change the tested rule.
- Each issue seals once. Scoring uses the verified Paired outcomes, checks every team and game count, and retries unresolved dates. MAE averages absolute errors. RMSE takes the square root after averaging squared errors. Both measure game contributions in index points across matched team windows. Adjacent forecasts share games. A prediction is never a fill. The first possible results are December 28 and January 18, subject to data coverage.

## Market forward test

Market answers one question. Does updating the first game with a saved pregame win probability reduce errors in the full seven or 28 days? The [daily models](#rolling-forward-test), scanner, sealed December 21 study and ten-minute lineup previews remain independent. The comparison gives Market information collected later than the morning forecasts.

**Timing and evidence.** The [reader](../worker/cloud_market.mjs) only requests the public monthly [Upset Watch archive](https://nbapredictions.happybuddha1008.workers.dev/api/upsets). It accepts a saved DraftKings and DARKO pair issued 50–60 minutes before tipoff with matching teams, game ID, tip and source freshness. Bookmaker price time is unknown. The closing line, retrospective reconstructions and live previews are ineligible. Raw quotes stay off the public Courtline pages. The predictor has no new code or scheduled task.

[Cloudflare alarms](https://developers.cloudflare.com/durable-objects/api/alarms/) schedule one check per distinct tip, targeting 45 minutes before play. Reject checks five minutes late or more. On January 17 the first attempt to seal the daily forecast is at 9:35 a.m. Eastern to accommodate the 10:30 a.m. game. A collision with the usual morning schedule runs both tasks. Missed, late or invalid inputs leave gaps. The same-zone GET uses [public routing](https://developers.cloudflare.com/workers/configuration/compatibility-flags/#global-fetch-strictly-public). No cron slot, subscription or new database was added.

**Calculation.** Convert each American moneyline to an implied probability and divide by the sum to remove the overround. Let p be the normalized home chance and m the average of Paired’s home and away predictions for this game. Market gives the home team m + 200 × (p − 0.5) and the away team m − 200 × (p − 0.5). DARKO substitutes the player probability and Mix takes the mean of the probabilities. Replace the original game contribution exactly once in each eligible horizon. Later games retain Paired. The two teams keep their original combined estimate.

**Scoring.** The [ledger](../worker/cloud_market_trial.mjs) retains the check under `marketCheck/<tip>` and appends each team once to `market/<start>/<days>`. SQLite transactions protect the sealed forecasts, queue and totals. Compare against verified basketball results, requiring matching original team counts and Paired estimates, with another check of the opening game's ID and tip. A discrepancy blocks that date for retry. The public trial.json shows coverage and team forecasts, then reports RMSE and MAE on all matched team windows and separately on the subset with morning Rotation and Persistence. Each team counts once per start. Dates overlap and games share opponents. These errors cannot measure trade returns.

### Historical Market replay

The [archive](../data/market_windows.csv) includes both teams for every game eligible by schedule, with blank challenger columns for missing inputs. The [summary](../web/market.json) compares 19 existing labels and controls plus Market, DARKO and Mix. Some controls are aliases retained for comparison. Scores are in reconstructed index points. Smaller errors are better.

| Origin dates in 2026 | Days | Matched games | Market RMSE | Paired RMSE | Rotation RMSE | Persistence RMSE | Lowest RMSE |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Nov 8 – Dec 13 | 7 | 184/230 | 200.01 | 208.34 | 201.45 | 201.98 | Market 200.01 |
| Dec 1 – Dec 13 only | 7 | 52/66 | 175.84 | 180.89 | 177.06 | 176.66 | NoMoves 175.18 |
| Nov 8 – Nov 22 | 28 | 86/109 | 472.43 | 485.34 | 445.59 | 457.44 | NoMoves 439.87 |

The scale of 200 was fixed before this comparison by rounding a prior exploratory fit of 200.43 on the 132 November snapshots. That fit regressed half the difference of actual index contributions on centered home probability without an intercept. November rows are in-sample for that choice. Every available 28-day start is in November. Even the December subset was previously inspected. The weekly lead over NoMatchup reverses on an individual date omission. Keep the model experimental pending new results.

[Historical controls](../src/market_history.py) use prior dates for team and player inputs and the realized schedule through December 19. Player coefficients use earlier seasons. Current-season Depth relies on observed appearances because opening rosters and transactions were unavailable. Persistence uses the gap exactly one horizon earlier when available and averages the two parents otherwise. The matchup, minutes and injury variants reproduce older experiments and differ from the new live feeds. Neither the saved sportsbook pairing nor this replay proves that an order could have been filled.

Run `make verify` to check the pinned team-level archive and recompute all displayed scores offline. Rebuilding with `node scripts/market_replay.mjs --build` also needs the pinned private player, injury and December 20 captures plus private/market-11.json and private/market-12.json. The [replay](../scripts/market_replay.mjs) verifies the two original snapshot hashes before using the shared Worker parser. Later downloads change as the archive evolves.

## Injury reports and starters

The ECC council recommended [Sleeper](https://docs.sleeper.com/) for a private, noncommercial morning snapshot and [NBA.com](https://www.nba.com/termsofuse) for game-specific starters. The Sleeper player map returned NBA records. Its general news clock cannot verify when a particular status changed. The [ESPN injury page](https://www.espn.com/nba/injuries) is a manual check because of [automated access restrictions](https://disneytermsofuse.com/english/). We could not verify a supported free [Real](https://www.realapp.com/) feed. This decision concerns the new injury and lineup inputs. Review source permissions before any commercial or trading use.

- Reserve one Sleeper request per Eastern date before fetching. Keep only active players on recognized teams with news updated within the last 48 hours. Resolve a unique normalized full name on the same team's recent minutes list. Discard duplicates and unknowns. For today's game multiply role weights by 0 for Out, 0.15 for Doubtful, 0.50 for Questionable and 0.90 for Probable. These are scenarios. They are not measured playing probabilities.
- Check the NBA.com daily lineup file against the scheduled matchup, date, player IDs, pregame state and clock. Expected fives have no effect. A confirmed starter overrides an injury flag. When all five match, replace the historical four-minute starter bonus with the current five's bonus in each past appearance. Remove confirmed inactives and redistribute 240 minutes with a 48-minute cap. Keep original minutes if fewer than five players remain. Only today's matchup changes, including both opponents, at both horizons.
- Score two parallel morning trials. The control skips both news inputs and has its own Persistence history. Missing feeds leave the underlying player estimate in place. Forward shows the counts and matching error comparison. The [historical replay](ROTATION.md#same-day-availability-replay) tests archived reports only. We cannot infer the live effect from that proxy.
- When a morning trial exists, the alarm targets ten minutes before each distinct tip. It reuses the same player history, morning injury snapshot and prior morning gaps. A preview requires at least one confirmed team and no downgrade of either team's morning confirmation. Opponents without a confirmed five retain their morning assumptions. A failed check can leave a blank. Previews stay separate from the scored rows. Reload Forward to see new checks.
- SQLite keeps filtered injury rows, the current pregame batch, morning evidence and dated checks private. Only team-level coverage, estimates and errors reach the website. No paid service, raw player feed, order or quote was added to the public dashboard.

## Comparing forecasts

The December 20 issue at 05:15:27 UTC remains intact. The dashboard adds a companion calculation from the same verified inputs at 05:43:48 UTC, before the first scheduled tip at 20:00 UTC. Its challenger forecasts are excluded from scoring for the original issue. Public fixture fields are limited to date, opponent, venue and expected game contribution. The [calendar](https://cme-nba-trading.pages.dev/#calendar) compares two hypothetical dates under the assumption of on-time inclusion. The original public issue's Paired values and paper counts remain unchanged.

The next new daily issue freezes three challengers alongside Paired. Adjusted separates team and opponent effects, Form uses the trailing 20 games and Drift applies the historical weighted league rate to scheduled games. All use the same dates. The original 7- and 28-day endpoints remain unchanged. The [research report](RESEARCH.md) documents sensitivities and test limitations.

## Scoring

The first issue-day games can be checked on **December 21, 2026**. The seven- and 28-day windows close on **December 27, 2026** and **January 17, 2027** Eastern, after the respective final boxes arrive. The program checks for unscored complete windows on subsequent runs. It compares the original and observed schedules, including the preceding day for rest, designated home team, opponent and neutral flag. Changed schedules or missing evidence leave a window unresolved. The job retains dated normalized games and the corresponding issue privately. It does not store the full upstream release files in Cloudflare. A reconstructed close can incorporate revisions unavailable when a forecast was issued.

Issue-day checks use the first day's frozen matchup projections. They keep each side's realized scoring components, report MAE and RMSE for active teams and leave errors null on idle dates. The longer windows also report competing RMSE and score the 80% intervals on active teams. The [interval score](https://bpb-us-w2.wpmucdn.com/web.sas.upenn.edu/dist/e/242/files/2016/10/Eval-1zd98h7.pdf#page=10) is width plus ten times the distance outside the range, with no distance penalty inside. Lower is better.

For each complete window it saves team realizations, root mean squared error against a zero-change baseline, mean absolute error, bias, interval coverage and separate coverage for active teams. Overlapping dates and shared opponents make these observations dependent. Shortened season-end windows stay out of full-horizon scores. Forecasting ends April 11, 2027. April 12–14 are reserved for outstanding basketball scores and retries of the closing index checks. The separate [December 21 study](FORWARD.md) keeps its own dates and forecasts. Scoring files stay private pending review.

The separate [Rotation comparison](ROTATION.md) scores a single December 21 issue at both horizons. It uses the outcomes saved by the original Paired forward check. A missing or invalid Rotation input leaves the Paired score intact and is retried on subsequent runs. Only the matched aggregate RMSE values appear under `forwardRmse` in a successful status response. Team scores stay private. The rolling daily models and manual scanner are unchanged.

**Trading performance remains unmeasured.** A later authorized study would require executable bids and asks with size, exact instrument definitions, independently reconciled fixing inputs, fees, slippage and official settlements. [The replay](REPLAY.md) checks one-contract scenarios. A favorable forecast error alone cannot establish positive expected value after costs.

## Maintenance

[Worker deployment](../src/cloud_deploy.py) uses the existing Wrangler installation, the original sealed forecast and no-entitlement paper batch, the public companion and both frozen forward studies. All five inputs are checked against known SHA-256 values before upload. Changing the program requires a deliberate deployment. Daily results are private database records independent of the deployed code.

| Private SQLite key | Content |
| --- | --- |
| `capture/<day>`, `season/<day>` | Normalized inputs, summary bridge IDs, Cup game and scoring slate |
| `issue/<day>`, `paper/<day>` | First sealed forecast and first quote coverage check |
| `score/<day>/<days>`, `forward/<days>` | Scored daily and December 21 windows |
| `rotation/<days>` | December 21 player forecasts and errors using the first verified Paired outcomes |
| `report/<timestamp>`, `latestAlerts` | Historical checks and latest private discrepancies |
| `error/<timestamp>` | Failure diagnostics |

Cloudflare confirmed this account already used its five free cron slots. The SQLite alarm needs none. [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) and [Durable Objects quotas](https://developers.cloudflare.com/durable-objects/platform/pricing/) apply across the account. Free capacity can be exhausted. An outage, late upstream feed, quota or changed schema may leave a stale issue. No plan change or paid service was activated.

The original macOS LaunchAgent `com.nanu731.courtline.daily` was disabled and unloaded after the first cloud run. Its plist, programs and private files under `~/Library/Application Support/Courtline/` are preserved as a dated backup. Do not run both publishers concurrently. New cloud records are not mirrored to that backup.
