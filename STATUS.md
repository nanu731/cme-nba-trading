# Project checkpoint · December 20, 2026 UTC

Started from main at ded3d1c. This checkout owns the record. See [the scope and council decision](SPEC.md). Three independent advisers selected Matt Pocock's vertical tests and parallel review approach. No paid service, broker connection or authorization for real trades was used.

## Daily release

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
