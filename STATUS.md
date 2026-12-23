# Project checkpoint · December 21, 2026 UTC

Started from main at ded3d1c. This checkout owns the record. See [the scope and council decision](docs/SPEC.md). Three independent advisers selected Matt Pocock's vertical tests and parallel review approach. No paid service, broker connection or authorization for real trades was used.

## Interface refresh · December 22

Published e8f89cf through [Cloudflare Pages MCP](https://93828ac0.cme-nba-trading.pages.dev). All six updated assets matched production byte for byte. Local Chrome suites passed at five widths. Doubling visible leaf text at 320px produced no page overflow on Daily, Scanner, Research or Audit. The mobile forecast now precedes history. No feed, journal, model or Worker changes. Continue scheduled validation.

## Portfolio stress and monitoring · December 21

From 95bfec2, [production Pages](https://8330fcb4.cme-nba-trading.pages.dev/audit#stress) deployed through MCP from f9aca12. The Scanner now charts tab-only paper equity and drawdown. [Offline scenarios](docs/REPLAY.md) test delayed liquidity, shared risk, intraday marks and margin stops. [Paper adapter](docs/PAPER.md) reserves before submission and looks up unresolved instructions on one host. No real broker, forced liquidation or distributed recovery. See [joint error study](docs/SENSITIVITY.md#common-calendar-shocks) and [airport proxies](docs/STUDY.md). No model changes.

Passed make verify (134 Python, 138 Node and frozen replays), two R checks and both five-width Chrome suites locally and in production. Last cloud run December 20 reported 30 gaps. Trial pending before December 21 15:05 UTC alarm. Existing cloud forecasting continues. Weekly public-source and trial review scheduled separately on device for the season. Next verify fresh pregame records and grade only complete windows. No entitlement, spending, outreach, live orders or demonstrated profit.

## Independent checklist review · December 21

Started at ecc7ffc. [Pages release](https://158bf961.cme-nba-trading.pages.dev) from 0840f9f passed both five-width Chrome suites locally and in production. Added session pins, a manual depth ladder, unavailable portfolio measures, contract directory and projected calendar. The Worker is unchanged. Its last published run still showed December 20, 30 gaps and a December 21 15:05 UTC alarm.

[Access review](docs/DATA_ACCESS.md) and [player and schedule diagnostics](docs/STUDY.md#where-paired-missed) support keeping Paired and the frozen trials. The [synthetic book](docs/REPLAY.md#synthetic-order-book-stress-tests) exercises sizing, depth, partial fills and stops offline only. No estimates of trading returns. Both R checks and make verify passed with the project reference Python 3.13 and NumPy 2.3.5 after two alternative environments failed byte-for-byte seed reproduction.

Next check the morning and pregame issues. Wait for observations before grading either horizon. No verified free automated feed, broker-specific margin, official daily record grant or order connection. No new spending, accounts or outreach.

## Profit audit follow-up

Started from clean main at 08642fe. [Methods, limitations and results](docs/DAILY.md#profit-audit-follow-up) and the [updated report](https://cme-nba-trading.pages.dev/audit#retest) cover the fixed starts, all scheduled openers, Tuesday scenarios and delayed player boxes. The five council perspectives and peer reviews favored freezing the denominator and testing execution separately. The stricter objection remains valid. There is no independent historical profit sample. Keep Paired on Daily and Scanner and the two frozen splices under observation with capital at $0.

- Worker 6c7c87f4-a070-4d26-b1a7-2eb8aa3b7248 deployed from 195f342 using the existing Wrangler, SQLite Durable Object and alarm. No additional paid resource, subscription, cron, dependencies or order path. [Pages d26d3f82](https://d26d3f82.cme-nba-trading.pages.dev/audit#retest) deployed from 049f65c via Cloudflare MCP. Ten public files matched the workspace. The last status still described the pre-deployment December 20 issue, 30 gaps, and the next alarm on December 21 at 15:05 UTC. The trial was pending.
- 129 Python tests, 127 Node tests, both R checks and offline reproduction passed. A Worker replay matched all 678 team outcomes and ten historical Tuesday RMSEs. Both five-width Chrome suites passed locally and on production. Browser fixtures cover populated reports. Private captures supplied the fixed-impact sensitivity, with effects frozen before the test. Independent reviews led to recovery of interrupted morning captures, whole-game omissions, stricter basis and schedule consistency, compatible legacy summaries and an explicit lag guard. The sibling predictor remained read-only at 6d96a35.
- Next check December 21 morning and pregame records, especially daily versus fixed counts, retained cutoffs, lag and source availability. Earliest full grades are December 28 and January 18 subject to complete results. A seven-day Monday start through the first Tuesday only tests the opener. The daily comparison also tests player contributions. No post-amendment official comparison, independent executable book, size, verified fill, realized drawdown or return has been established. The cloud path logs quote gaps. The [private replay](docs/REPLAY.md) handles supplied evidence offline only.

## Optimized weights and profit audit

Resumed from 44100f2. The [weight study](docs/DAILY.md#weights-after-the-first-game) found that the fitted rules repeat Rotation splice weekly and NoMoves splice over four weeks. No 28-day start could train on an earlier complete window. The [profit audit](https://cme-nba-trading.pages.dev/audit) documents the missing execution evidence, team concentration, realized Cup bracket, fixing-date reversals, costs and risks. Projected net dollars and ROI remain unknown. Paired still powers Daily and Scanner. No funds, orders or simulated fills.

The Worker release 2ef231d2 includes the frozen policy, separate non-overlapping scores and corrected-tip recovery. [Pages 7ad5387c](https://7ad5387c.cme-nba-trading.pages.dev/audit) came from eb3c7e0 via Cloudflare MCP. The existing free resources and alarm were reused. Eight production assets matched local files, the feed was pending and the next alarm was December 21 at 15:05 UTC. NBA Match Predictor remained read-only at 6d96a35.

123 Python tests, 100 Node tests, both R audits and offline reproduction passed. Both Chrome suites passed locally and on production with five widths. The report and 400-word explanation work without JavaScript. Test data covered the populated and blocked states. Journal storage boundaries and inconsistent same-issue fair values were fixed in 5232b5c and af1d33f.

Next check the first eligible pregame pair after the December 21 morning issue. Verify that both horizons reserve the first eligible start and that failed or blocked windows stay visible. The first possible grades are December 28 and January 18. Reconcile the December 31 methodology amendment before using any later settlement. No profit estimate is supported until executable prices, exact contracts, official closes and costs are available.

## Matchup weighting

Resumed from 2a2582a. The [council decision, rules and scores](docs/DAILY.md#matchup-weights) cover 184 seven-day and 86 four-week opening games. Matchup ranked sixth of 31 twice. Rotation splice and NoMoves splice remain the respective historical leaders. Equal splice placed second twice. Keep Paired on Daily and Scanner and test all three additions prospectively. No return claim follows from index errors.

Worker 5d85dba8 deployed via Wrangler from 2fddcd2. [Pages 3db5d3a0](https://3db5d3a0.cme-nba-trading.pages.dev/#backtest) deployed via Cloudflare MCP from c71e590. The existing alarm is set for December 21 at 15:05 UTC. Six public assets matched local files. The trial feed was pending as expected. No new service, fee, dependency or alarm. NBA Match Predictor remained read-only.

118 Python and 94 Node tests passed, both R audits and offline reproduction. The Worker reproduced all 15 matched scores for both horizons and both weekly subsets. Independent decimal arithmetic checked the additional forecasts. Both Chrome suites passed locally and in production at five widths. Additional local checks covered touch, tab focus, reduced motion, grayscale, the accessibility tree, 200% root text, no-script access and return navigation. A fresh agent review prompted the explicit runner-up and coverage explanation. Populated live views used fixtures. Physical devices, screen reader speech and human usability were not tested.

Next verify the first live pair after the scheduled December 21 pregame check, subject to source availability. Inspect both sides for identical weights and 15 forecasts each. Watch for first possible scores on December 28 and January 18. Keep missing inputs as gaps.

## Market with player models

Resumed from 6db3eb2. The [matched comparison](docs/DAILY.md#market-with-player-models) ranks six combinations alongside all 22 earlier forecasts. Rotation splice led at seven days and NoMoves splice led at 28. The ECC council favored keeping Paired on Daily and Scanner while running all six forward. The weekly leader changes on December starts and two of the 30 weekly omission checks. All four-week starts overlap November calibration. No evidence of trading returns.

Released the Worker changes from 04784cc via Wrangler as f5980a3f and the site from a563805 via [Cloudflare Pages MCP](https://4018b765.cme-nba-trading.pages.dev/#backtest). Verified the December 21 15:05 UTC alarm, pending feed and five production files. No new plan, database, alarm, dependency or order path. The predictor remained read-only at 6d96a35.

114 Python and 90 Node tests passed, plus both R audits, offline reproduction and both Chrome suites at five widths locally and in production. The Worker matched Python on 360 player outputs and the historical replay on both horizons. Scored browser states and the morning-to-pregame integration check used fixtures.

Next check the first eligible pair after December 21 at 6:15 p.m. Eastern, subject to the schedule, published player boxes and saved pregame inputs. Verify two complete team rows per game and all 12 entries per row. The first possible scoring dates are December 28 and January 18. Preserve missing inputs as gaps.

## Market model

Resumed from dfdf16a. The ECC council selected a separate pregame comparison and kept Paired for Daily and Scanner. [Protocol and results](docs/DAILY.md#market-forward-test) cover the November calibration, incomplete coverage and observed roster fallback. Market had the lowest full weekly error but lost the December subset and the four-week comparison. The full four-week replay includes calibration dates. No trade or return inference is supported.

Deployed 5748aff via Wrangler as Worker 6e52dabb and via Cloudflare MCP as [Pages d5892b0a](https://d5892b0a.cme-nba-trading.pages.dev/#backtest). Verified the next alarm at December 21 15:05 UTC and the public pending response. No new paid resource, plan, dependency or cron. The predictor remained read-only at 6d96a35.

109 Python and 82 Node tests passed, both R checks, offline reproduction, local and production Chrome checks at five widths, and five deployed file comparisons. Independent numerical review reproduced 678 outcomes, 540 matched forecasts per new variant and 132 error metrics. The local reader accepted two live saved pairs and excluded a preview. Forward scores and populated states in browser checks used test fixtures.

Next verify the first scheduled Worker capture on December 21 at 6:15 p.m. Eastern, subject to the morning issue and actual schedule. The production cross-Worker read has not yet occurred. Check scored rows on December 28 and January 18 after the results are complete. Preserve the separate morning trial and frozen comparison.

## Morning injuries and pregame lineups

Resumed from f6b0080. The [source decision and timing rules](docs/DAILY.md#injury-reports-and-starters) cover Sleeper and NBA.com. The [1,800-row replay](docs/ROTATION.md#same-day-availability-replay) compared all 17 existing labels and two fixed-fit controls. The report proxy reduced both test errors by under 0.2% at both horizons and worsened four-week validation. Keep Paired on Daily and Scanner. The live feeds and starting-five adjustment have no demonstrated performance yet.

Deployed 4869977 as Worker 8aea4362 with Wrangler and [Pages e3ce7d23](https://e3ce7d23.cme-nba-trading.pages.dev/#forward) via MCP. Verified matching app and research files, public pending trial and next alarm December 21 at 15:05 UTC. All 104 Python and 73 Node tests passed, both R audits, offline reproduction, the private availability replay and both browser suites locally and on production. Preview and score UI checks used fixtures. No new dependencies or paid resources.

Next verify the first morning issue and its team coverage, then check the ten-minute previews for confirmed fives. A live NBA.com sample returned 14 expected teams while six already playing were excluded. Check matched morning errors after December 28 and January 18 subject to complete inputs. Keep the original frozen December 21 comparison intact.

## Repository organization

From b5e901a, moved source, scripts, Worker modules, tests, data and notes into the [reviewer map](README.md#reviewing-the-code). Run Make from the root. The three ECC reviewers checked the new import paths, release manifests and documentation. The web bundle and Worker sources are unchanged. No deployment or scheduler change was needed.

All 103 Python and 67 Node tests passed with the private seed present, plus both R checks, two Chrome suites at five widths and offline reproduction. The Worker assembled with all eleven modules and verified input hashes. The Pages allowlist and optional Mac installer paths resolved. The next scheduled trial and publication-lag checks remain as described below.

## Rolling model comparison

Resumed from 91524b3. The ECC council favored a private fixed fit with daily player updates, a full horizon between Persistence comparisons and a separate, untouched December 21 benchmark. [Daily protocol](docs/DAILY.md#rolling-forward-test) documents coverage, cutoffs and scoring. Deployed Worker 6aeea17c with Wrangler and [Pages release 8d342799](https://8d342799.cme-nba-trading.pages.dev/#forward) via MCP from afde11c. Verified the public pending response and the December 21 15:05 UTC alarm. No paid resource or dependency added.

Ponytail review covered release boundaries, input quality, scoring and website flows. Fixed duplicate summary statistics and incomplete overtime handling. All 103 Python and 67 Node tests passed, including private Rotation parity on all 60 forecasts, plus both R checks, offline reproduction and both production browser suites at five widths. Scored UI states used test fixtures. The first scheduled player update and matched scores remain pending. Check the dated trial after the first alarm and monitor player publication lag. No forecast has been backfilled.

## Investor research and fixing scenarios

Resumed at 2510a93. Read the [research instructions](https://docs.google.com/document/d/1FW_lU06dN5511W6rb7pGloayd_VbbzzeMtRgZ1hNLzo/edit?tab=t.0), requested and read the [new research conversation](https://chatgpt.com/c/6b27635e-5128-83ea-ac5e-3dc710a8895e), checked Stock Unlock's valuation workflow and recovered the [Eisman review](docs/RESEARCH.md#steve-eisman-and-the-manual-scanner). Three separate source reviews cover [Damodaran](docs/investors/DAMODARAN.md), [Carlson](docs/investors/CARLSON.md) and [both Patient Investor sources](docs/investors/PATIENT.md). The council prioritized comparable forecasts, price hurdles and explicit uncertainty. See the [decision before replay](docs/SPEC.md#investor-research--decision-before-replay). The [combined report](docs/investors/INVESTORS.md) also covers [Pronk](docs/investors/PRONK.md), [Stock Unlock](docs/investors/STOCK_UNLOCK.md), the commercial overlap and the market-maker critique.

The [matched game replay](docs/RANGES.md) reproduced the frozen Paired estimates at common origins. It supports counts 1–14. Weekly interval score worsened and four-week score improved slightly, with low coverage at longer counts. Keep the original Daily estimates and present the matched errors as scenarios only. Verified the generated table independently of the website and passed 20 range and daily-job checks.

The [Persistence test](docs/PERSISTENCE.md) missed the threshold on both horizons and lost both validation comparisons against Rotation. An independent decimal check matched 960 metrics from the archives. Three new model tests and 30 pricing and scanner tests passed. Reviewers checked 5,040 quoting scenarios and caught near-tie rounding, now covered by a browser regression. The [practice view](https://cme-nba-trading.pages.dev/#scanner) and [source notes](https://cme-nba-trading.pages.dev/research#investors) are on Pages. The initial 36c25dc release passed both browser suites locally and in production. The source audit then tightened the language for the 1,122 opposite errors and 496 weekly minute comparisons.

[Cloudflare Pages release f5bd6e85](https://f5bd6e85.cme-nba-trading.pages.dev/#scanner) serves b9121d9. Both production browser suites passed at five widths and ten files matched the workspace byte for byte. A clean archive passed 102 Python tests, 60 Node tests, both R checks and full offline reproduction including the new range table. The Worker still reported all 30 teams, 30 missing quotes, zero decisions and the next issue scheduled for December 21 at 15:05 UTC. No Worker change, entitlement, dependency, position or fee was added. Leave Paired daily, compare Rotation separately at the December 28 and January 18 checks, and preserve gaps pending authorized data.

## Rotation roster and minutes follow-up

Resumed from d1e4ca7 on main. The ECC council led to [prespecified checks](docs/SPEC.md#depth--roster-and-minutes-experiment) in ea2bf6c and 176d9f5. Separate agents assembled NBA movements, opening rosters and evaluation, followed by independent timing, method and numerical audits. The review caught same-day sender attribution and distinguished a 0:00 appearance from an absent player. The [full results](docs/DEPTH.md) and 1,800 matched forecasts in 5231556 retain negative results.

- Depth reduced misplaced minutes by 9.64% and 9.98%. Weekly minutes improved across all six four-week periods. The 28-day reduction fell to 0.31% after excluding the first four weeks. Index RMSE rose versus Rotation at both horizons. Neither passed. Keep the original December 21 forecasts and daily Paired scanner. Any further test of new-club roles and current availability needs a fresh period.
- Full replay matched the archived outputs and every original Rotation control. Both original studies and 60 sealed forecasts reproduced. A clean checkout passed 96 Python tests, 57 Node tests and both R checks. The data audit matched 2,065 of 2,066 opening entries. Transaction dates lack first-publication timestamps. Private captures are required for a new fit.
- [Cloudflare Pages release 18d7d139](https://18d7d139.cme-nba-trading.pages.dev/#backtest) serves 2a92bbc. Both browser suites passed locally and in production at five widths. Verified eight deployed assets byte for byte, the December 21 15:05 UTC alarm, 30 missing quotes and no decisions. No Worker, dependency, broker or paid service changes. The next existing forward checks remain December 28 and January 18, subject to complete matching results.

## Independent player model

Resumed on main at 72767bc. The ECC council recorded the [comparison protocol](docs/SPEC.md#rotation-challenger--december-20-2026) in db46ee5 before scoring. Agents worked separately on participant boxes, injury cutoffs and evaluation. Independent reviewers checked identity, time boundaries, numerical results and delivery. See the [research and data limits](docs/ROTATION.md) and [forward protocol](docs/FORWARD.md).

- Rotation uses player rates, prior minutes, observed starts, available reports and opposing player profiles. A reviewer reproduced the 1,800 validation and test predictions in a94f485 without team forecasts. On the 15-point grid, validation chose Rotation alone twice. Its retrospective 2025–26 test RMSE was 181.04 against Paired's 186.64 at seven days and 468.73 against 488.32 at 28 days. Removing March 10 through April 6 shrinks both gains below 1%. Resampling adjacent dates includes reversals at both horizons. The daily forecasts and scanner retain Paired.
- 90d370f froze all 60 Rotation estimates before December 21 using the original cutoff and schedule. This is a single comparison. Worker release 0b2c3d31-deef-4351-bd62-565abe19594e uses ebbebb8 to score both models against the same verified actuals. Only league RMSE is added to the status feed after verification. [Cloudflare Pages release c0d34308](https://c0d34308.cme-nba-trading.pages.dev/#backtest) serves 404d54f. Verified the [public Forward view](https://cme-nba-trading.pages.dev/#forward), seven matching assets, a healthy prior run and the next alarm on December 21 at 15:05 UTC. The journal still shows 30 gaps and no decisions.
- Private inputs reproduced the full fit and sealed forecasts. A clean tracked checkout passed 72 Python tests, 57 Node tests, both R checks and offline reproduction. Local and production Chrome suites passed at five widths. Synthetic status responses in an isolated browser showed both aggregate results without changing the service. No dependencies, paid services, trades or new permissions.
- Next checks are December 28, 2026 and January 18, 2027 Eastern, subject to complete boxes and a matching schedule. For later prospective tests, prioritize rosters and minute accuracy. A larger sample and permitted executable prices, costs and settlement data are still needed to assess economic value.

## Manual scanner and Eisman research

Resumed at 934455b. The [scanner](https://cme-nba-trading.pages.dev/#scanner) runs on [Pages release f544ac9d](https://f544ac9d.cme-nba-trading.pages.dev/#scanner), published through Cloudflare MCP from b5bf642. No Worker changes, costs, dependencies, live quotes or new permissions. Verified the existing 16:15 UTC cloud run succeeded for December 20 with 414 finals, 30 gaps and the next alarm set for December 21 at 15:05 UTC.

- The ECC council and separate research, development and review groups evaluated both sides of a manual settlement scenario. The [four-stage research and evidence](docs/RESEARCH.md#steve-eisman-and-the-manual-scanner) include the research chat's critique and independent review of selected videos, transcripts and public Substack text. Calculations in 4305a85 and 2ac583e reproduce the concentration and shared errors. The largest absolute difference between Paired and Adjusted picked Washington 14/24 weeks and 5/6 four-week periods. The exploratory test had no price inputs.
- Users choose a short or longer time window within 28 days and an exact candidate date. The price lists stay in page memory, isolated by product and date. Fee and slippage entries are required. Unpriced teams stay visible without a rank. The one-game test, shared opponents and break-even levels explain each estimate. The automated paper journal still records missing data and no fills. No economic outcome was measured.
- Independent reviewers found ambiguous thousands separators, stale entry times, first-week inconsistencies, a keyboard detour and insufficient precision near break-even. Checked the fixes using 51 Python and 55 Node tests, the R source audit, byte-for-byte offline reproduction and both Chrome suites locally and in production at five widths. A separate production check matched six static assets, the December 20 issue and December 19 reconstructed close. Both sides and all three sorts agreed with independent calculations for all 30 teams on December 22 and January 12 using synthetic quotes. During entry and navigation the request check allowed only known logo and site icon GETs. Reloading cleared the entries.
- Pending evidence includes official levels, publication terms, actual listings and independently time-stamped market depth. Continue the scheduled basketball evaluations. Compare candidate selection with abstention only after permission and sufficient market evidence. No additional outreach or trading authorized.

## Website copy review

Resumed from 80ffc75. Three independent agents reviewed the beginner guides and forms, the research page and the text generated by the dashboard. Applied the Humanizer edits in d432856 and published [Pages release 35c5540c](https://35c5540c.cme-nba-trading.pages.dev/). The guides distinguish index points from game scores and explain how prices and costs affect a hypothetical trade. The backtest now names the full 28-day period omitted in the sensitivity check. Both Chrome suites passed locally and in production at five widths. No forecasts, formulas, market permissions or scheduled jobs changed. Official prices and index data still require separate access.

## Plain-language guides and repository review

- Resumed at f22860d. [Pages release e67d8f07](https://e67d8f07.cme-nba-trading.pages.dev/) serves f20e6b8. All six interactive views have keyboard-accessible help, with additional explanations on Research and in the price dialog. The forecast explains when the range spans gains and losses. The missing-quote state says to skip. No model, order, Worker or settlement logic changed.
- The walkthrough distinguishes the 7D history control from the 7-day forecast selector. A hypothetical Micro finishing 15 points above the ask returns $1 after two points of slippage and $0.30 in fees. Lowering the final level to five points above the ask breaks even. Verified both cases in Chrome. No positions or returns are claimed.
- Local and production browser suites passed. Verified all teams and 62 history dates, five widths including 320 pixels, keyboard reopening and closing, comparison text, stale and unavailable inputs, and logo fallback. Also rotated a touch viewport with the form filled, double-submitted to one result, and checked the no-script research link. No human usability study was performed.
- The repository review reproduced a unit test failure without Rscript and Codex. 5aeeae3 isolates that platform-only test, improves installer diagnostics and protects local Cloudflare variable files. A clean copy of tracked files without private inputs passed 50 Python and 47 Node tests and rebuilt the cloud seed and study snapshots byte for byte. The separate R source audit passed. [Setup and architecture](README.md) distinguish offline verification, optional tests and deployment. Verified the GitHub homepage and description and retained private visibility.
- The next evidence remains the scheduled daily run and eventual observed game outcomes. Licensed official NBA values and executable quotes remain unavailable. Keep gaps and fills separate.

## Cloud migration and team charts

- Resumed from 23a331b. [Production](https://cme-nba-trading.pages.dev/) uses Worker c896e9c and [Pages release 630b04fa](https://630b04fa.cme-nba-trading.pages.dev/) at be3bdcd. Cloudflare MCP lacked Workers Editor access. With explicit approval, deployed the Worker and its SQLite Durable Object via existing Wrangler. MCP published Pages and independently confirmed the Worker, namespace, zero cron slots consumed and successful deployment. No dependencies or paid plans added.
- The five free cron slots were occupied. [Durable Object alarms](https://developers.cloudflare.com/durable-objects/api/alarms/) handle the [daily job](docs/DAILY.md) at 10:05, 10:15 and 11:15 Eastern. The first alarm at 06:43 UTC completed on Cloudflare, using 414 regular-season finals. [Live status](https://cme-nba-trading.pages.dev/status.json) confirmed the next alarm for December 20, 15:05 UTC. It has yet to fire at this checkpoint. Verified that all four public JSON routes reach the Worker, match expected data and return no-cache responses. Six attempted private paths returned 404. Disabled and unloaded only the Mac Courtline LaunchAgent. Its journal and forecast matched the preserved originals byte for byte.
- The first issue and null-quote paper journal migrated intact. With no licensed quotes or official index file, all 30 quotes remain missing, zero fills are simulated and the 180 team-date observations have no official pairs. No returns measured. The [data-access limits](docs/RECONCILIATION.md) remain. The R audit and authorized-input replay tools remain offline. The active no-entitlement journal, model, scoring, reconstructed closes and gap checks run in Cloudflare.
- Compared 13,901 numeric forecast fields across five dates against Python, with maximum difference below 1.4 × 10⁻¹². Six historical score reports and two synthetic forward reports agreed within 7 × 10⁻¹³. Simulated season testing yielded 113 issues, 113 journal dates and 306 daily scores. These are implementation tests. The first live one-day outcome is due December 21. Independent review found excessive CSV parser memory, duplicate gap risk on retries, missing baseline and season-end chart handling. Corrected each. The revised parser used about 15 MB after garbage collection for the captured schedule, down from 129 MB.
- Passed 49 Python and 47 Node tests, R checks, offline reproduction, local and production Chrome tests. Checked 30 ESPN logos, team names on image failure, 62 dates, comparing teams, irregular data, calendar, stale states, keyboard and touch interactions and five widths down to 320 pixels. The chart starts with a 7,500 pregame baseline on October 19, then 61 reconstructed closes. It distinguishes game forecasts, movement and historical levels. No quote or investment performance series was substituted.

### Interface and performance review

The first decision is which team to inspect and how much its index changed. The team view now leads with a selectable estimate, daily movement bars and a peer comparison, leaving the current forecast visible. Interaction references include [Yahoo Finance](https://en-global.help.yahoo.com/kb/SLN24677.html), [Robinhood](https://robinhood.com/us/en/support/articles/using-charts/) and [TradingView](https://www.tradingview.com/support/solutions/43000543053-compare-see-how-symbols-perform-side-by-side/). Team marks are served by the [ESPN CDN](https://a.espncdn.com/i/teamlogos/nba/500/bos.png).

| Final production Chrome trace | Observed | Assessment |
| --- | ---: | --- |
| Largest contentful paint | 503 ms | Good in this unthrottled reload |
| Cumulative layout shift | 0.00 | Good in this reload |
| Time to first byte | 47 ms | Lab observation |
| Interaction to next paint | Unavailable | No field data or user interaction trace |

DevTools recorded 41 requests, including all four dynamic routes with HTTP 200. No estimated paint savings from changing CSS delivery. The static site uses native modules and SVG. Independent snapshots load in parallel. [Web Vitals guidance](https://web.dev/articles/vitals) distinguishes field evidence from individual traces.

- `web/trend.mjs:54` — Season now includes the opening baseline. Verified New York at −46 points on December 19.
- `web/trend.mjs:199` — Team selection scrolls focus into view. Verified at 320 × 640.
- `web/app.mjs:35` — Forecast horizon persists separately from historical range.
- `web/logos.mjs:13` — ESPN mappings verified for all teams. Mobile tables can display the logo alone, with full names in the accessibility tree and on image failure.

## Daily index checks and settlement review

- Resumed at 5ed5ef0. The [seven NBA filings](docs/MARKETS.md#daily-settlement-evidence) agree on 09:59–10:00 CT. The older procedure linked from CME's FAQ instead uses 09:14–09:15 CT for the lead month. Use the NBA filing as launch evidence. Wait for written confirmation about operational marks. The next-day 09:00 CT index publication, final fixing and executable prices are separate.
- [The access review and comparison protocol](docs/RECONCILIATION.md) document the zero listed benchmark fees, required license and lack of a confirmed NBA delivery channel. The authorized inquiry was sent. No reply in the thread at 06:15 UTC. No agreement, order, fee, access to official data, live quote or fill. The next step is to verify CME's response and request owner approval before accepting any terms.
- The installed Mac job at ae0f8c3 published [production through Cloudflare MCP](https://631ea400.cme-nba-trading.pages.dev/#checks) and exited successfully at 06:14:02 UTC. The first attempt at 45481ab stopped before deployment when uploaded assets were still reported missing. Registering their hashes fixed that. The job now waits for the deployment stage to succeed. Verified all eleven public files, content security headers, no-cache on the checks and the exact public rows. A retry at 06:14:23 UTC kept the publication marker, original forecast, single report revision and paper journal unchanged. Active schedule and limits are in [Daily](docs/DAILY.md).
- [The live dashboard](https://cme-nba-trading.pages.dev/#checks) contains 180 estimates for December 14–19. At publication 150 lacked permissioned observations and 30 were pending their release time. Independent arithmetic reproduced the estimates including the Cup Final. There were no official pairs to evaluate. The private job logs discrepancies to a hundredth of a point. No official values, differences or licensed source information enter the public view.
- Review found and corrected incomplete timestamps, historical coverage before a grant, an unfiltered challenger field, premature deployment success, ambiguous methodology matches and early stopping on retries of the final close. The December 31 method change needs verification. Qualification awards remain unresolved at the final regular-season close.
- Passed 49 Python and 35 Node tests, the R source checks and offline reproduction. Headless Chrome inspected the local and live site at five widths, all 180 estimates, 60 daily and 60 archived projections, cutoff warnings, keyboard controls and missing or invalid data. The one-hundredth discrepancy and revision tests use synthetic releases. The private journal still has 30 no-entitlement gaps and no net result.

## Research and forecast comparison

- Resumed from b26a635. The NBA Futures Research chat completed four passes using the owner's Google Doc method. The first two responses exceeded the thread reader's text limit. The final response explicitly recovered the missing conclusions. [Research and economic review](docs/RESEARCH.md) combines the report with primary-source checks and independent calculations. The conflicting daily settlement windows remain unresolved.
- [Published release](https://e8ee8b69.cme-nba-trading.pages.dev/) and the installed job use b61e36f. Verified the production script, comparisons and daily JSON byte for byte. The Mac run exited successfully, kept the same forecast and one journal batch with 30 null quotes and zero fills. A fresh isolated run with the installed environment reproduced every public team comparison from downloaded inputs. The public December 20 challengers were calculated separately at 05:43:48 UTC. They will not count as original forecasts.
- The Backtest page shows the schedule benchmark, model differences by team and date, block resampling and the March 10 reversal. Daily compares all four active models. Calendar compares dated scenarios, inspects each game and tests an equal-size Micro pair with explicit costs. It cannot identify actual listings or certify a fixing. No quote access, expenditure, trades or estimated returns.
- Reviewers found conflicts in monthly expiries, shared finals, starting levels, one-sided fixture dates and scoring incomplete sets of competing forecasts. Added rejection tests for these cases. Cross-checked two historical origins for all 30 teams including challenger values, plus one-day scores for eight and ten active teams. Original study and separate December 21 forecasts still reproduce.
- 37 Python tests, 35 Node tests, R source checks and offline reproduction passed. Headless Chrome verified production controls, calendar, all 60 forecast comparisons, sensitivity details and five viewports. A canceled favicon reload during rapid navigation is tracked separately from image failures. Both visible logos decoded successfully.
- Next evidence comes from scoring the December 20 issue-day games on or after December 21. Compare the first fully synchronized challengers on subsequent issues. Inspect failures and eventual scores in the [private job records](docs/DAILY.md). Keep official-index reconciliation and missing market inputs separate from basketball performance.

## Initial daily release

- Resumed at 4bb7745. [The installed job](docs/DAILY.md) at 609635a runs at 10:15 a.m. and 11:15 a.m. Mac local time with an additional early attempt on January 17. It publishes the first dated issue to [Cloudflare Pages](https://cme-nba-trading.pages.dev/) and keeps all raw captures and scoring records private. The Mac must be logged in and able to reach its sources.
- [December 20 deployment](https://681d9fa4.cme-nba-trading.pages.dev/) contains 60 team forecasts from 414 current-season finals. HTTP 200, no-cache and the deployed daily file's SHA-256 matched expectations. Chrome verified the 60 daily and 60 archived projections, stale and missing data, paper status, prices, keyboard, navigation and five screen widths.
- The first scheduler attempt rejected its journal location. Corrected to the private folder and preserved the original files. Three successful job runs across two revisions produced one publication and one unchanged journal batch. Verified all source hashes and 30 null quotes, zero decisions, zero fills and no net result. No paid subscription or live trading access. [Data access evidence](docs/DATA_ACCESS.md) and [paper rules](docs/PAPER.md) cover the current limits.
- [The R audit](docs/NBA_SOURCES.md) examined 203,005 archived events and four later game summaries. Two scoring conflicts were excluded from possession comparisons. The direct NBA play-by-play request returned no usable data. Archived NBA Stats events, ESPN and the three R packages support the audit. The injury archive was stale. No new feature was fitted on prospective results.
- 32 Python and 24 Node tests passed, along with R checks and offline reproduction. The daily scoring function matched all team forecasts, outcomes and RMSE in historical seven- and 28-day blocks starting October 27 and November 17. These are implementation checks. No forward results are available yet.
- A separate run in empty temporary storage used the installed runtime and its scheduled environment. Fresh downloads reproduced all 60 estimates and ranges from 414 finals, completed the R audit and logged only gaps. The test had no publication flag or access to the active journal as its output.
- Fresh reviewers flagged the pre-tip deadline, possible hash drift on retries, season-end scoring, early Manchester tip and idle-team coverage. The job now checks those conditions. A changed schedule or missing final leaves the affected score unresolved.

## Original release

- [Courtline on Pages](https://cme-nba-trading.pages.dev/) returned HTTP 200. The static deployment [a9230073](https://a9230073.cme-nba-trading.pages.dev/) used the web tree at be87e5f. Verified content security headers and the deployed app with headless Chrome. GitHub is private. Only site files are public.
- The [basketball study](docs/STUDY.md) at 183ca18 covers 6,150 prior games and 410 current-season finals. Team decomposition 9332d05 and sensitivity check 92aad0d retain the freeze. Independent reruns measured a maximum 0.078 point shift in the December snapshot after three input corrections.
- Commit a8a994d freezes the first prospective study. Its 60 forecasts reproduced to six decimal places. Offline replication 61159e0 reproduced web data, windows and team report byte for byte.
- 21 Python tests and 17 Node tests passed. Browser checks exercised all 60 projections, filtering, sorting, keyboard and mobile navigation, pricing and stale display prevention, incomplete JSON and horizontal reflow at 320, 390, 768, 1024 and 1440 CSS pixels. This was browser emulation without physical-device or assistive-technology user testing.

## Independent review

### Standards

Corrected four issues. The replay now rejects contradictory product-month definitions. The chart shows uncertainty only at the calibrated endpoint. Browser Back restores the team list. Tiny dollar estimates retain their sign and precision. Added incomplete-bound rejection. Definition authenticity still requires independent evidence.

### Spec

Corrected four issues. Browser Back and dollar precision overlapped with standards findings. The desk now labels the retrospective start and reports active-team coverage. The [replay schema](docs/REPLAY.md) includes all four required files. The independent quantitative review also identified realized schedules, neutral-site labels, correlated rows and the risk of treating game windows as listed expiries.

## Next evidence

1. Review the automatic daily scores starting no earlier than December 27, 2026 and January 17, 2027 Eastern. The locked [forward test](docs/FORWARD.md) has separate earliest dates of December 28, 2026 and January 18, 2027. Confirm schedules and final boxes before publishing results.
2. Reconcile the December 31 methodology filing and secure permitted, zero-cost contract definitions, executable books and settlements before a real historical replay. Do not treat website prices as a reusable feed. Keep an unresolved record when an input is missing.
3. Retain the research-only release. Any future execution project requires separate authorization and budget, account eligibility, fill and margin evidence, risk limits, reconciliation and a shutdown test. There is no estimated strategy ROI.
