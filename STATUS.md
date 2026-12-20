# Project checkpoint · December 20, 2026 UTC

Started from main at ded3d1c. This checkout owns the record. See [the scope and council decision](SPEC.md). Three independent advisers selected Matt Pocock's vertical tests and parallel review approach. No paid service, broker connection or authorization for real trades was used.

## Daily index checks and settlement review

- Resumed at 5ed5ef0. The [seven NBA filings](MARKETS.md#daily-settlement-evidence) agree on 09:59–10:00 CT. The older procedure linked from CME's FAQ instead uses 09:14–09:15 CT for the lead month. Use the NBA filing as launch evidence. Wait for written confirmation about operational marks. The next-day 09:00 CT index publication, final fixing and executable prices are separate.
- [The access review and comparison protocol](RECONCILIATION.md) document the zero listed benchmark fees, required license and lack of a confirmed NBA delivery channel. The authorized inquiry was sent. No reply in the thread at 06:15 UTC. No agreement, order, fee, access to official data, live quote or fill. The next step is to verify CME's response and request owner approval before accepting any terms.
- The installed Mac job at ae0f8c3 published [production through Cloudflare MCP](https://631ea400.cme-nba-trading.pages.dev/#checks) and exited successfully at 06:14:02 UTC. The first attempt at 45481ab stopped before deployment when uploaded assets were still reported missing. Registering their hashes fixed that. The job now waits for the deployment stage to succeed. Verified all eleven public files, content security headers, no-cache on the checks and the exact public rows. A retry at 06:14:23 UTC kept the publication marker, original forecast, single report revision and paper journal unchanged. Active schedule and limits are in [Daily](DAILY.md).
- [The live dashboard](https://cme-nba-trading.pages.dev/#checks) contains 180 estimates for December 14–19. At publication 150 lacked permissioned observations and 30 were pending their release time. Independent arithmetic reproduced the estimates including the Cup Final. There were no official pairs to evaluate. The private job logs discrepancies to a hundredth of a point. No official values, differences or licensed source information enter the public view.
- Review found and corrected incomplete timestamps, historical coverage before a grant, an unfiltered challenger field, premature deployment success, ambiguous methodology matches and early stopping on retries of the final close. The December 31 method change needs verification. Qualification awards remain unresolved at the final regular-season close.
- Passed 49 Python and 35 Node tests, the R source checks and offline reproduction. Headless Chrome inspected the local and live site at five widths, all 180 estimates, 60 daily and 60 archived projections, cutoff warnings, keyboard controls and missing or invalid data. The one-hundredth discrepancy and revision tests use synthetic releases. The private journal still has 30 no-entitlement gaps and no net result.

## Research and forecast comparison

- Resumed from b26a635. The NBA Futures Research chat completed four passes using the owner's Google Doc method. The first two responses exceeded the thread reader's text limit. The final response explicitly recovered the missing conclusions. [Research and economic review](RESEARCH.md) combines the report with primary-source checks and independent calculations. The conflicting daily settlement windows remain unresolved.
- [Published release](https://e8ee8b69.cme-nba-trading.pages.dev/) and the installed job use b61e36f. Verified the production script, comparisons and daily JSON byte for byte. The Mac run exited successfully, kept the same forecast and one journal batch with 30 null quotes and zero fills. A fresh isolated run with the installed environment reproduced every public team comparison from downloaded inputs. The public December 20 challengers were calculated separately at 05:43:48 UTC. They will not count as original forecasts.
- The Backtest page shows the schedule benchmark, model differences by team and date, block resampling and the March 10 reversal. Daily compares all four active models. Calendar compares dated scenarios, inspects each game and tests an equal-size Micro pair with explicit costs. It cannot identify actual listings or certify a fixing. No quote access, expenditure, trades or estimated returns.
- Reviewers found conflicts in monthly expiries, shared finals, starting levels, one-sided fixture dates and scoring incomplete sets of competing forecasts. Added rejection tests for these cases. Cross-checked two historical origins for all 30 teams including challenger values, plus one-day scores for eight and ten active teams. Original study and separate December 21 forecasts still reproduce.
- 37 Python tests, 35 Node tests, R source checks and offline reproduction passed. Headless Chrome verified production controls, calendar, all 60 forecast comparisons, sensitivity details and five viewports. A canceled favicon reload during rapid navigation is tracked separately from image failures. Both visible logos decoded successfully.
- Next evidence comes from scoring the December 20 issue-day games on or after December 21. Compare the first fully synchronized challengers on subsequent issues. Inspect failures and eventual scores in the [private job records](DAILY.md). Keep official-index reconciliation and missing market inputs separate from basketball performance.

## Initial daily release

- Resumed at 4bb7745. [The installed job](DAILY.md) at 609635a runs at 10:15 a.m. and 11:15 a.m. Mac local time with an additional early attempt on January 17. It publishes the first dated issue to [Cloudflare Pages](https://cme-nba-trading.pages.dev/) and keeps all raw captures and scoring records private. The Mac must be logged in and able to reach its sources.
- [December 20 deployment](https://681d9fa4.cme-nba-trading.pages.dev/) contains 60 team forecasts from 414 current-season finals. HTTP 200, no-cache and the deployed daily file's SHA-256 matched expectations. Chrome verified the 60 daily and 60 archived projections, stale and missing data, paper status, prices, keyboard, navigation and five screen widths.
- The first scheduler attempt rejected its journal location. Corrected to the private folder and preserved the original files. Three successful job runs across two revisions produced one publication and one unchanged journal batch. Verified all source hashes and 30 null quotes, zero decisions, zero fills and no net result. No paid subscription or live trading access. [Data access evidence](DATA_ACCESS.md) and [paper rules](PAPER.md) cover the current limits.
- [The R audit](NBA_SOURCES.md) examined 203,005 archived events and four later game summaries. Two scoring conflicts were excluded from possession comparisons. The direct NBA play-by-play request returned no usable data. Archived NBA Stats events, ESPN and the three R packages support the audit. The injury archive was stale. No new feature was fitted on prospective results.
- 32 Python and 24 Node tests passed, along with R checks and offline reproduction. The daily scoring function matched all team forecasts, outcomes and RMSE in historical seven- and 28-day blocks starting October 27 and November 17. These are implementation checks. No forward results are available yet.
- A separate run in empty temporary storage used the installed runtime and its scheduled environment. Fresh downloads reproduced all 60 estimates and ranges from 414 finals, completed the R audit and logged only gaps. The test had no publication flag or access to the active journal as its output.
- Fresh reviewers flagged the pre-tip deadline, possible hash drift on retries, season-end scoring, early Manchester tip and idle-team coverage. The job now checks those conditions. A changed schedule or missing final leaves the affected score unresolved.

## Original release

- [Courtline on Pages](https://cme-nba-trading.pages.dev/) returned HTTP 200. The static deployment [a9230073](https://a9230073.cme-nba-trading.pages.dev/) used the web tree at be87e5f. Verified content security headers and the deployed app with headless Chrome. GitHub is private. Only site files are public.
- The [basketball study](STUDY.md) at 183ca18 covers 6,150 prior games and 410 current-season finals. Team decomposition 9332d05 and sensitivity check 92aad0d retain the freeze. Independent reruns measured a maximum 0.078 point shift in the December snapshot after three input corrections.
- Commit a8a994d freezes the first prospective study. Its 60 forecasts reproduced to six decimal places. Offline replication 61159e0 reproduced web data, windows and team report byte for byte.
- 21 Python tests and 17 Node tests passed. Browser checks exercised all 60 projections, filtering, sorting, keyboard and mobile navigation, pricing and stale display prevention, incomplete JSON and horizontal reflow at 320, 390, 768, 1024 and 1440 CSS pixels. This was browser emulation without physical-device or assistive-technology user testing.

## Independent review

### Standards

Corrected four issues. The replay now rejects contradictory product-month definitions. The chart shows uncertainty only at the calibrated endpoint. Browser Back restores the team list. Tiny dollar estimates retain their sign and precision. Added incomplete-bound rejection. Definition authenticity still requires independent evidence.

### Spec

Corrected four issues. Browser Back and dollar precision overlapped with standards findings. The desk now labels the retrospective start and reports active-team coverage. The [replay schema](REPLAY.md) includes all four required files. The independent quantitative review also identified realized schedules, neutral-site labels, correlated rows and the risk of treating game windows as listed expiries.

## Next evidence

1. Review the automatic daily scores starting no earlier than December 27, 2026 and January 17, 2027 Eastern. The locked [forward test](FORWARD.md) has separate earliest dates of December 28, 2026 and January 18, 2027. Confirm schedules and final boxes before publishing results.
2. Reconcile the December 31 methodology filing and secure permitted, zero-cost contract definitions, executable books and settlements before a real historical replay. Do not treat website prices as a reusable feed. Keep an unresolved record when an input is missing.
3. Retain the research-only release. Any future execution project requires separate authorization and budget, account eligibility, fill and margin evidence, risk limits, reconciliation and a shutdown test. There is no estimated strategy ROI.
