# Does Courtline forecast anything the market misses?

**December 20, 2026 · Research report for the 30 NBA team indexes**

Courtline forecasts basketball contributions more accurately than a zero-change forecast in the historical test. Its lead over another reasonable basketball model is small enough to reverse when a single four-week block is omitted. We cannot tell whether either model beats a price someone could have traded. The next evidence will come from forecasts frozen together before play, exact records of games entering each window, and eventually independent, permissioned market observations. The $0 budget, missing-quote log and prohibition on assumed fills remain in place.

This report combines the four-part review in the owner's NBA Futures Research conversation with independent calculations from the [archived basketball study](STUDY.md). The roles below are simulated perspectives. Their agreement has no statistical weight. The calculations, documents and observed data carry the evidence.

## Five views and what would change them

| Perspective | Position and strongest evidence | Distinct test |
| --- | --- | --- |
| Practitioner | An apparently profitable mark may never have been available for one contract. Both published daily settlement procedures allow prices without a trade in the calculation window. | Measure size and quotation age on both sides after a realistic decision delay. Count missed observations. |
| Academic | One season offers few independent four-week tests. [Diebold and Mariano](https://users.ssc.wisc.edu/~behansen/718/DieboldMariano1995.pdf) show why forecast comparison requires attention to the dependence of loss differences. | Resample entire dates with both models and every team together. Compare against the same schedule. |
| Skeptic | Everyone can see the schedule. Looking across many teams, dates and settings for the best backtest increases the chance of a lucky result, a problem studied by [White](https://doi.org/10.1111/1468-0262.00152). | Keep all eligible teams, lock the primary comparison and repeat it prospectively. |
| Economist | A participant could rationally accept a less attractive mean payoff in exchange for protection against a business risk. [CME describes potential applications](https://www.cmegroup.com/articles/faqs/faq-cme-fspi-sports-index-futures-and-methodology.html), but participant mix and actual risk premia remain unknown. | Test residual pricing differences after controlling for maturity, volatility, spreads and available size. Distinguish compensation for inventory risk from delayed information. |
| Historian | In an [NBA betting-line study](https://doi.org/10.1016/j.frl.2015.02.004), early adjustments for absences could disappear by game time. That is a reason to measure timing, with no direct evidence for this new futures market. | Record when news was published, received and usable. Compare launch-period results with later independent periods. |

## Contradictions that matter

| Dispute | Evidence now | What would decide it |
| --- | --- | --- |
| Schedule volume or team quality? | League drift captures little of the historical improvement. Two strength models are close. | Compare all models against the same future outcomes using information available at issuance. |
| More player information or more noise? | Injury reports lagged in the [first capture](NBA_SOURCES.md). Final player status can reveal information unavailable at forecast time. | Compare time-stamped morning and pregame forecasts of identical games. Keep missing reports unknown. |
| A reliable average or a few extreme periods? | Paired lost three of six four-week comparisons to Adjusted. | Examine team contributions, omit each whole period in turn and repeat on new data. |
| A visible price or executable demand? | Both settlement procedures permit fallbacks. Missing entitlement tells us nothing about market depth. | Match contemporaneous books and sizes to exact instrument definitions and later actual settlements. |
| Mistaken expectations or rational risk transfer? | Commercial hedging, enthusiasm for popular teams and liquidity compensation could produce similar residuals. | Predefine a mechanism and disconfirm it out of sample after costs, controlling for exposure and information latency. |
| A durable effect or a launch anomaly? | [The first official NBA close](https://futuresports.com/governance/announcements/fspi-nba-team-indexes-commence-publication) was published December 15. Earlier basketball histories predate this product. | Keep early evidence separate and require replication in subsequent periods. |

The practitioner has the strongest direct evidence about execution. Historical analogies have the weakest evidence about this particular market. The shared conclusion is that the forecast, quote, decision and outcome need separate timestamps. The blind spot is selection. Events with large model disagreements might have especially poor liquidity, or they might attract more market makers. No-entitlement rows cannot resolve this. Later, compare observation failure rates by event, time, team and maturity across a predetermined universe.

## Independent calculations

The [comparison code](compare_windows.py) checks the frozen input hashes before calculating results. It adds a schedule benchmark using the 150-day exponentially weighted league contribution per team-game times the scheduled count. Opposing differences cancel across a regular-season game. The remaining league total is eight times combined steals minus five times combined turnovers. This benchmark uses only earlier games. Its sum agrees with the aggregate Paired forecast at all 60 validation and test origins.

| 2025–26 benchmark | 7-day RMSE | Paired wins | 28-day RMSE | Paired wins |
| --- | ---: | ---: | ---: | ---: |
| Flat | 229.52 | 22/24 | 663.39 | 6/6 |
| League drift | 228.71 | 22/24 | 659.32 | 6/6 |
| Previous 20 games | 203.69 | 19/24 | 554.02 | 3/6 |
| Adjusted | 187.56 | 13/24 | 490.00 | 3/6 |
| Paired | 186.64 | — | 488.32 | — |

RMSE is in game-contribution points. A win means lower mean squared error over all 30 teams for one block. The drift benchmark explains about 2.1% and 2.7% of the respective reductions in mean squared error relative to Flat. Team and matchup information appear useful historically. That conclusion falls short of identifying which strength model will be better prospectively.

### Why March 10 matters

The table reports the mean squared error difference for each four-week block, Adjusted minus Paired, followed by RMSE on the five remaining blocks. Positive differences favor Paired. No models were refitted for the omissions.

| Block start | Gap in points² | Paired without block | Adjusted without block |
| --- | ---: | ---: | ---: |
| Oct 21, 2025 | +5,883 | 458.77 | 459.63 |
| Nov 18 | −4,372 | 500.62 | 503.45 |
| Dec 16 | −17,198 | 499.25 | 504.64 |
| Jan 13, 2026 | −623 | 502.19 | 504.28 |
| Feb 10 | +5,018 | 501.56 | 502.53 |
| Mar 10 | +21,155 | 465.43 | 463.00 |

March 10 contained 214 games. Paired had smaller absolute errors for 20 teams. Washington, Charlotte and San Antonio contributed the three largest improvements in squared error that period. The result does not establish whether revisions, roster shocks or ordinary variation caused those differences. All six blocks stay in the original result.

The median block difference was +106 points² weekly and +2,197 points² over four weeks. Resampling pairs of neighboring blocks, preserving all teams and both forecasts, produced central 95% ranges of −183 to +892 and −9,536 to +13,231 points² for the mean differences. The calculation uses 10,000 draws with replacement, a circular end boundary and seed 20261220. Both ranges cross zero. Six four-week blocks have particularly limited information. These are post-hoc sensitivity checks, with no claim of significance or independent replication. See the [interactive report](https://cme-nba-trading.pages.dev/#backtest).

## Economic interpretation

Suppose a team is expected to add 100 points but the ask already exceeds the current index by 120 points. A buyer expecting no other changes faces a 20-point shortfall before fees. This illustration has no observed quote behind it. In general, the estimated fixing minus the ask equals expected index movement minus the premium already included in the ask.

For dollars per point **M** and incremental dollar costs **C**, the following are conditional calculations. Cross each quoted side once. Include fees, extra slippage, funding and relevant settlement expenses once. Margin calls, partial execution and price impact can worsen outcomes.

| Exposure | Long | Short |
| --- | --- | --- |
| Exit the same contract early | M × (future bid − entry ask) − C | M × (entry bid − future ask) − C |
| Hold to the official final | M × (final − entry ask) − C | M × (entry bid − final) − C |
| Equal-size calendar pair through both fixings | M × (later final − earlier final − later ask + earlier bid) − C | M × (later bid − earlier ask − later final + earlier final) − C |

The [Micro rules](https://www.cmegroup.com/rulebook/CME/I/26.pdf) set $0.10 per point. [Standard contracts](https://www.cmegroup.com/rulebook/CME/I/25.pdf) use $10. The same dollar of fees consumes ten points on a Micro and 0.1 points on a standard. The larger multiplier increases exposure. See [the fee scenarios and market tests](MARKETS.md).

**Short horizon.** A game's surprise affects the cumulative index. An injury during the same game could lower expectations for subsequent contests enough to reverse the sign of a longer-dated futures move. Test same-contract repricing after the information becomes usable. Assess one-day game error separately.

**Longer horizon.** The expected qualification adjustment alone equals 300 times playoff probability minus 150 once the decision is eligible. A ten-percentage-point change moves that component 30 points. The chance of playing additional games and receiving postseason awards changes too. A June model needs their joint distribution, conditional on advancement. Until schedules, milestones and [publication rules](MECHANICS.md) are reconciled, the tool limits itself to regular-season scenarios.

**Calendar example.** In the December 20 issue, 18 teams had one game, 11 had two and one had none before the December 22 morning cutoff under the on-time assumption. All 30 counts differed from the seven-day window. Boston projected +13.60 through the earlier date versus +85.18 over seven days. The [calendar](https://cme-nba-trading.pages.dev/#calendar) also isolates contributions between dates. It verifies reciprocal fixtures without asserting that either date has a listed, liquid contract.

## Source conflict and corrections

**Original December 20 review.** The initial research answer treated one daily procedure as definitive. Independent verification found two different windows and fallback methods. The final research response corrected the claim and left the conflict open.

**Follow-up on December 20, 2026.** CME filed **09:59–10:00 CT** as the normal daily settlement window for the NBA launch. We give the NBA filing greater weight because [17 CFR §40.1, Terms and conditions (1)(vi)](https://www.ecfr.gov/current/title-17/chapter-I/part-40/section-40.1) includes daily settlement procedures in contract terms and [§40.2(a)(3)(ii)](https://www.law.cornell.edu/cfr/text/17/40.2) requires those rules in the self-certification. All [seven NBA product records](MARKETS.md#daily-settlement-evidence) carry the same November 30 Appendix G, including the five Micro weekly series. [CME's December 14 notice](https://www.cmegroup.com/notices/electronic-trading/2026/12/20261214.html) confirms the first trade date of December 15.

We checked the CFTC's [market rules](https://www.cftc.gov/IndustryOversight/IndustryFilings/TradingOrganizationRules) and [product terms](https://www.cftc.gov/IndustryOversight/IndustryFilings/PTCDCMRules) registers for status dates from October 23 through December 18. We found no superseding FSPI daily procedure. The [CME FAQ, question 22](https://www.cmegroup.com/articles/faqs/faq-cme-fspi-sports-index-futures-and-methodology.html) still links to an [October 23 procedure](https://cmegroupclientsite.atlassian.net/wiki/spaces/EPICSANDBOX/pages/1962835973) giving 09:14–09:15 CT for the lead month. A dated CME clarification covering the monthly and weekly contracts would resolve which procedure it applied. Daily mark reconstruction stays disabled. Neither procedure makes a mark executable.

The [09:00 CT benchmark publication](https://futuresports.com/docs/fspi-index-calculation-and-publication-schedule.pdf#page=2) supplies the prior calendar day's official close. An expiring contract uses that close for its scheduled final fixing under [Rule 2503.A](https://www.cmegroup.com/rulebook/CME/I/25.pdf#page=2) or [Rule 2603.A](https://www.cmegroup.com/rulebook/CME/I/26.pdf#page=2). If the index goes unpublished that day, final determination moves to the next publication day.

[Filing 26-635](https://www.cftc.gov/filings/orgrules/rules12152670557.pdf#page=2) concerns a December 31 methodology change. Its redacted appendix does not establish a new scoring table or resolve the settlement conflict. The [filing docket](https://www.cftc.gov/IndustryOversight/IndustryFilings/PTCDCMRules/70247) showed review status on December 20. Preserve the scoring version and flag affected scenarios.

## Peer review and decision

The research chat assigned subjective reliability scores to five findings. They measure the chat's confidence in the stated claims and have no statistical interpretation.

| Finding | Assessment | Remaining challenge |
| --- | ---: | --- |
| A forecasted rise alone cannot demonstrate trading profit | 10/10 | Observe the price already offered for that change. |
| A daily mark cannot prove execution | 10/10 | Verify timestamp, size, latency and fill evidence. |
| Persistent inefficiency is unproven | 10/10 | Repeat matched evaluations across periods. |
| Maturity and milestones require separate treatment | 9/10 | Reconcile actual game inclusion and conditional awards. |
| Paired beat zero in the retrospective test | 8/10 | Repeat on contemporaneous schedules. The chat rated durable superiority over Adjusted only 4/10. |

The chat graded its own report B+. This was a self-assessment. The review leaned heavily on trading risks. Its least supported conjecture was that unusual events worsen liquidity. A missing sixth perspective, the benchmark administrator, would first ask whether our reconstructed target matches the originally published official index at each vintage. A later corrected box cannot answer that question.

**What changed.** Preserve the existing [forward study](FORWARD.md). Freeze Paired, Adjusted, Form and league drift together from the next new issue. Score issue-day games, seven-day and 28-day forecasts separately. Report error, coverage, interval width and the penalty for misses. The December 20 challenger comparison was computed after the first issue from the same archived inputs and is excluded from prospective scores. [The job record](DAILY.md) describes storage and timing.

**What would change the decision.** First verify the official benchmark version and each publication. Then test whether Courtline improves on contemporaneous market forecasts in untouched periods. A regression of final minus midpoint on model minus midpoint shares the same noisy midpoint on both sides and can manufacture apparent predictive power. Compare forecast losses directly as well. Evaluate after-cost scenarios using independently observed quotes and correct timestamps. Record every rejected, missing and pending observation. The final question is whether any advantage survives real execution constraints and independent replication. Under [current access](DATA_ACCESS.md) that question remains open.
