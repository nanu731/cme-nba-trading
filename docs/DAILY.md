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

### Market with player models

For each of Rotation, Depth and NoMoves we tested two simple rules. **50/50** averages the player and Market forecasts for the full horizon. **Splice** takes the player forecast, subtracts its opening game and adds Market’s estimate for that game. Later games retain the player model. Each horizon uses its own estimates. No weights were optimized on this sample.

The [replay](../src/blend_study.py) uses the [opening games](../data/blend_inputs.csv) and the same 22 rows as the original Market study. The [full table](../web/blends.json) ranks all 28 by RMSE. Lower values indicate smaller errors in reconstructed index points. Each game contributes both teams.

| Horizon | Games | Lowest RMSE | RMSE | MAE | Best prior RMSE |
| --- | ---: | --- | ---: | ---: | --- |
| 7 days | 184 of 230 | Rotation splice | 194.64 | 155.28 | Market 200.01 |
| 28 days | 86 of 109 | NoMoves splice | 430.14 | 347.14 | NoMoves 439.87 |

Rotation splice led weekly starts through November 24 by only 0.02 points over NoMoves splice. Those windows closed before December. On 52 December games, NoMoves splice led at 171.17, followed by Depth splice at 171.43 and Rotation splice at 172.53. Removing one start date at a time preserved the full-sample leaders in 30 of 30 and 13 of 13 checks. Removing seven consecutive calendar days of starts at a time preserved them in 28 of 30 and 9 of 9 checks. These checks overlap. They test how the rankings depend on the sample. All four-week starts were in the calibration month. We had seen the historical outcomes before designing the combinations.

The council recommended prospective testing for all six. Paired continues to drive Daily and Scanner. In the morning, [Depth and NoMoves](../worker/cloud_depth.mjs) use the same boxes and player effects as Rotation. Depth starts a new role history when a player changes team in the boxes. NoMoves uses the observed team without that reset. The live feed uses same-day availability with a fading effect on later minutes. Historical reports and daily player-effect fits differ from these live inputs.

The Worker stores the private morning estimates under `depth/<day>`. A failed depth calculation can leave that date without combined forecasts across the league. Market and the original morning trial continue independently. At the existing pregame check, require both teams to have complete, timestamp-matched morning inputs. Skip the pair if either side is missing. No later lineup preview or backfill can enter a score. On Forward, compare the six combinations and six controls only within their common sample. The live table counts team forecasts. One complete game adds two.

Run `make verify` for offline reproduction. With the pinned private inputs, `python3 src/blend_study.py --replay` rebuilds the opening-game archive. `python3 src/depth_seed.py` rebuilds the private Worker seed and local reference values. The Worker package excludes those reference values. The trial reuses the existing [SQLite Durable Object](https://developers.cloudflare.com/durable-objects/platform/pricing/), alarm and data requests.

### Matchup weights

Does changing the weights game by game improve accuracy? On the [same 540 team forecasts](../web/matchup.json), Matchup ranked sixth of 31 by RMSE at both horizons. The [replay](../src/matchup_study.py) keeps all 28 previous forecasts and adds three rules. Each shares later games equally among Rotation, Depth and NoMoves. The rules differ only in how they forecast the game on the first day.

- **Matchup** gives Market the favorite’s normalized win probability as its weight. The three player models split the rest. Those closer to Market’s expected difference between the teams get more weight.
- **Fixed 75%** always gives Market 75% and shares the rest equally among the three player models. This checks whether varying the split helps.
- **Equal splice** gives Market the entire first game. This checks whether using the player models for that game helps at all.

For each opening forecast, let g be half the difference between the two teams’ index contributions. Market’s weight is the smaller of 1 and 0.5 + |gMarket| / 200, using the original Market scale. A player model’s relative weight is 1 / (1 + |gPlayer − gMarket| / 100). Normalize those three values to share the remaining weight. A 100-point difference halves the relative weight. Swapping teams changes the signs and preserves every weight. The 100-point scale is a design assumption. No coefficients were fitted in this test.

| Horizon | Matched games | Prior leader RMSE | Equal splice | Fixed 75% | Matchup | Matchup MAE |
| --- | ---: | --- | ---: | ---: | ---: | ---: |
| 7 days | 184 / 230 | Rotation splice 194.64 | 194.93 | 196.39 | 196.91 | 156.67 |
| 28 days | 86 / 109 | NoMoves splice 430.14 | 432.55 | 434.98 | 435.47 | 352.60 |

On the 52 matched opening games for December’s seven-day forecasts, NoMoves splice led at 171.17, Equal splice scored 171.65 and Matchup scored 172.93. Matchup never beat Fixed 75% or the original horizon leader in 30 weekly and nine four-week omissions of seven consecutive start dates. These are overlapping sensitivity checks. Every 28-day start was in the November calibration sample. The outcomes had already been inspected, so the rankings support a prospective comparison only.

**ECC council decision.** The architect proposed using favorite strength and model disagreement. The skeptic challenged whether the opener should change forecasts against unrelated opponents. The pragmatist preferred a simple favorite-based weight and equal player shares. The critic favored keeping Market for the whole opener and using agreement to change later games. We restricted dynamic weighting to the opener and included Equal splice to test the strongest fixed alternative. The historical leaders remain the benchmarks. Paired continues to drive Daily and Scanner.

The [Worker](../worker/cloud_market_trial.mjs) uses the existing morning seal and 45-minute pregame check. Forward scores the three new rules and 12 existing live forecasts on complete pairs. The historical ranking includes additional research variants and aliases. A missing side, different weights, stale seal or incomplete forecast withholds the combined score. The first eligible live game will show both projections and the four shares. Unavailable quotes remain gaps. No trade proceeds from this trial.

### Weights after the first game

We held the Market opener fixed and optimized nonnegative shares of Rotation, Depth and NoMoves summing to one. Since each splice already contains the same opener, weighting the splices preserves it exactly. The [solver](../src/optimized_study.py) uses the eight-decimal archives, integer cross-products and rational arithmetic to compare the interior optimum and three edges. The loss is squared error on the whole team window.

The [replay](../web/optimized.json) keeps all 31 original forecasts and adds Walk-forward. It uses only starts at least one horizon before each new start to estimate the player weights. It averages the three splices equally until at least one window has ended. This controls the timing of the weights only. Market calibration, corrected boxes, realized schedules and previous inspection of outcomes still limit the comparison.

| Days | Full fit after Market | Fitted RMSE | Walk-forward RMSE | Games with earlier results | Equal RMSE |
| --- | --- | ---: | ---: | ---: | ---: |
| 7 | 100% Rotation | 194.64 | 194.77 | 151 of 184 | 194.93 |
| 28 | 100% NoMoves | 430.14 | 432.55 | 0 of 86 | 432.55 |

The weekly fit on starts through November 24 gave 52.22% to Rotation and 47.78% to NoMoves. Applied after those windows ended to December starts, it scored 171.83 versus 171.65 for equal thirds. Depth's zero weight in that fit says little about its independent value because the forecasts move together. The critic proposed pooling Depth and NoMoves and fitting prior seasons. Those seasons lack comparable Market inputs. We retained the full-window objective and used equal weights for cold starts.

**Forward protocol.** From December 21 the frozen rules are aliases for existing forecasts. The [Worker](../worker/cloud_market_trial.mjs) keeps the 15 matched series and adds a four-row comparison for non-overlapping starts. It reserves the first complete pair's date and every subsequent eligible date at least one horizon later. All eligible pairs on a reserved date count. Missing scores cannot free an already reserved window. The `optimized` record gives the alias, first possible start, selection status, reserved, blocked and scored counts, and RMSE and MAE for all three splices and Equal splice. When opening metadata is corrected, a retry requires the captured identities, tips and recomputed schedule and outcomes to agree with the original records. It never changes an issued estimate or sealed score.

The [profit audit](https://cme-nba-trading.pages.dev/audit) and [diagnostic script](../src/forecast_audit.py) cover selection, realized Cup matchups, tail errors and correlated exposure. The prior workflow still records missing quotes. Neither the fitted aliases nor the historical Walk-forward rule enter the scanner or authorize an order.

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

## Profit audit follow-up

**Decision before the live sample.** Keep Daily and Scanner on Paired. Freeze Market for the opener, Rotation for later games at seven days and NoMoves at 28. Keep Equal splice and all three individual splices. The council favored fixing the opportunity set before looking at data availability. The counterargument was to restrict evaluation to production-identical observations. The historical archive cannot provide them. The solution is a descriptive replay, a separate prospective comparison, and zero capital. No result here is a return.

### Reproduction and limits

- Run `make verify`. [The Python audit](../src/forecast_audit.py) reproduces [the published summary](../web/optimized.json) under each horizon's `audit` key. [Node](../tests/node/test_cloud_score.mjs) checks all 678 Tuesday totals against observed boxes, reconstructs the two-team opening blends and compares ten Worker RMSEs and both reversal counts. The player portions use archived estimates. With the original private inputs, `python3 src/market_history.py | cmp - data/tuesday.csv` independently rebuilds [the cutoff archive](../data/tuesday.csv).
- The eligible universe is both teams of each regular-season opener in [the original archive](../data/market_windows.csv). For incomplete pregame inputs the fallback uses Paired on **both** teams. It supplies no quote, execution or return. The 184 of 230 and 86 of 109 complete games score separately. Use original matched scores when comparing against the 32 historical rows. Use the fallback scores when asking what would happen on the whole observed schedule.
- Historical calendar origins start Sunday November 8 and advance by a full horizon. This leaves six weekly starts and one longer start. The secondary Monday check starts November 9. The live fixed calendar begins Monday December 21. The separate daily comparison uses overlapping windows. Count all calendar dates, including days without a game. No reselection after a gap. Excluding November removes calibration starts. Starting December 6 avoids the known realized semifinal bracket leak. Neither step makes the previously inspected outcomes an untouched sample.
- The Tuesday cutoff is the last Tuesday at or before the exclusive forecast endpoint. Compare the original projection and the forecast excluding contributions on and after the cutoff against **one** target. Leave game one untouched. A Monday short start has just the opener, so the player split cannot matter. A change of sign requires two nonzero opposite signs. The regular-season box total assumes timely publication. This cannot price a monthly listing, an early exit, a delayed fixing, a playoff or an award. See [CME Chapter 26](https://www.cmegroup.com/rulebook/CME/I/26.pdf#page=2).
- Every historical sensitivity stays descriptive. Leave-one-club-out drops both sides of a club's openers. Leave-one-week-out drops seven consecutive start dates. Both leave some later opponent exposures intact. The earlier audit also inspects individual team errors, tails and the excluded subset. No test uses an opponent known only later to label a historical result as prospective.

### Fixed player impact and publication lag

With the same private inputs, `python3 src/market_history.py --box-lag` holds player impacts at their November 6 values, before evaluation. New players have neutral effects. Rates and roles continue to move with available boxes. The one-day delay withholds yesterday’s player boxes while retaining the team schedule for rest. This uses the same sportsbook opener, historical reports and realized schedule. It cannot reproduce the actual live injury and lineup releases.

| Matched full-window RMSE | 368 weekly rows | 172 four-week rows |
| --- | ---: | ---: |
| Refit by date | 194.64 | 430.14 |
| Frozen with yesterday’s player boxes | 194.03 | 434.41 |
| Frozen with one extra day of delay | 194.08 | 435.64 |

The live impact seed uses games through December 18. Reusing it on earlier starts would leak outcomes. The proxy shows why the four-week ranking should be treated cautiously. No strategy selection uses these scores.

### Live records and failure handling

The existing alarm, storage binding and public read paths are unchanged. [Each horizon](../worker/cloud_market_trial.mjs) keeps the original comparisons and adds `audit` for fixed starts and `daily` for every start. The primary denominator comes from the saved morning slate. If interrupted after the primary commit, the next trial can recover only that issue's own saved schedule. A missing morning has unknown game count. Each opening game counts once. Pending checks, missed checks, unavailable pairs and incomplete model sets stay distinct. Missing inputs never produce a scored Market pair.

[The daily job](../worker/cloud_job.mjs) keeps normalized inputs privately. These include injury and lineup snapshots, the player cutoff, role projections, player totals after the scenario cutoff, schedule and pregame retrieval and save times. Sportsbook event time remains unknown. Only the first verified full-window outcome supplies the pre-Tuesday boxes. A later corrected tip must reconcile to that original score. Counts use games for coverage and team rows for Tuesday sign changes. RMSE, MAE and worst misses are in points. The live omission check removes one complete start or all opening pairs involving one team. Omission checks with nothing left are unavailable. Repeated dates are dependent. Free-tier quotas, source changes and missed reports can still cause gaps.

### Execution remains disabled

The [cloud journal](PAPER.md) records unavailable books for all 30 teams. The [private scenario replay](REPLAY.md) checks exact identity, permission, price age and size, reconciled methodology, official starting levels, declared costs and risk limits. It compares forecast error with midpoint error and reports delayed-price stress only if evidence exists. No trading plan has been activated. Do not infer authorization or price quality from file presence. Before any future test, verify the [December 31 amendment](https://www.cftc.gov/filings/orgrules/rules12152670557.pdf), official fixing and instrument calendar, account permissions, applicable costs, margin and the funding and loss assumptions. Missing quotes are gaps. Only actual broker records could establish fills or realized profits.
