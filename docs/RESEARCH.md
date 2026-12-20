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

The [comparison code](../src/compare_windows.py) checks the frozen input hashes before calculating results. It adds a schedule benchmark using the 150-day exponentially weighted league contribution per team-game times the scheduled count. Opposing differences cancel across a regular-season game. The remaining league total is eight times combined steals minus five times combined turnovers. This benchmark uses only earlier games. Its sum agrees with the aggregate Paired forecast at all 60 validation and test origins.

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

## Steve Eisman and the manual scanner

**December 20, 2026.** What has to happen before this particular contract ends for its price to make sense? The [scanner](https://cme-nba-trading.pages.dev/#scanner) answers that question in points and dollars. Its strongest use is spotting a fragile assumption. A team can improve and still disappoint someone who paid for an even bigger improvement. One game can also drive two rows that look like separate opportunities.

This review combines the [NBA Futures Research conversation](https://chatgpt.com/c/6b27635e-5128-83ea-ac5e-3dc710a8895e), separate source reviews, an ECC decision council and a fresh replay of Courtline's frozen basketball data. We followed the four stages of the [supplied research guide](https://docs.google.com/document/d/1FW_lU06dN5511W6rb7pGloayd_VbbzzeMtRgZ1hNLzo/edit?tab=t.0). The five perspectives are analytic roles. The chat reported its own research agents and self-review. We verified the sources and ran the calculations here.

### What Eisman actually did

| Evidence | What it supports | What we can test in basketball |
| --- | --- | --- |
| [Housing, 05:18](https://www.youtube.com/watch?v=9vu9gfv2G4M&t=318s) and [the November 18 account](https://realeismanplaybook.substack.com/p/steve-eisman-reveals-the-truth-about) | He lined up different mortgage vintages at the same month of life. A seasonal improvement in delinquencies challenged the bearish case. He also acknowledges underestimating the scale. | Match by days and games remaining, then by opponents, rest and season stage. Compare a streak with what that particular schedule should have produced. Report how many observations the matching excluded. |
| [Loan reset, 07:57](https://www.youtube.com/watch?v=9vu9gfv2G4M&t=477s) and [2010 Senate testimony](https://www.help.senate.gov/imo/media/doc/Eisman.pdf) | He worked from the event that changed borrowers' ability to pay and traced the incentives of lenders and intermediaries. In education he compared the distribution of loan funding with the distribution of defaults. These were arguments for a position. | Specify the event, the box-score statistic it changes and when it reaches the index. A roster change might affect minutes, assists and turnovers. Test those links separately so offsetting mistakes cannot masquerade as a good explanation. |
| [Personal portfolio preview](https://realeismanplaybook.substack.com/p/steve-eisman-reveals-his-personal) and [December 2, 30:41–33:59](https://www.youtube.com/watch?v=eBJltAr3PjQ&t=1841s) | He distinguishes his long-term stock research from trading. He asks for a specific catalyst, a valuation comparison and written reasons to change his mind. At [33:45](https://www.youtube.com/watch?v=eBJltAr3PjQ&t=2025s) he recalls keeping Citigroup because it looked cheap after his reason for owning it had failed. | Name the evidence that would overturn a forecast before the game starts. A seven-day miss remains a miss even if a later month moves as expected. A new explanation gets a new timestamp. |
| [December 4 commentary](https://realeismanplaybook.substack.com/p/openai-growth-slows-and-what-it-means) and [video at 15:44](https://www.youtube.com/watch?v=Bh0huqOUkNI&t=944s) and [20:13](https://www.youtube.com/watch?v=Bh0huqOUkNI&t=1213s) | He traces one customer's potential difficulty through a supplier and a wider group of chip companies. This is his risk scenario. | Two team contracts may depend on a single game. A long on one team plus a short on its opponent can amplify exposure to the same result. A second expiry may include that game again. The scanner identifies ranked opponents in the selected window. |
| [June 12 rate discussion](https://www.youtube.com/watch?v=ZJcROsc9j8o&t=130s), [September 4 follow-up](https://www.youtube.com/watch?v=RhLLwfwlNAU&t=173s) and [September 11 written admission](https://realeismanplaybook.substack.com/p/ai-terminator-fears-grow-and-rates) | He abandoned 4.5% as the precise yield threshold for trouble in equities. The broader mechanism could remain plausible even when the specific call failed. | Freeze the proposed threshold and score it on the promised date. A replacement filter needs new data. No automatic penalty or bonus enters Courtline because a famous investor proposed an analogy. |
| [July 2018 Tesla short](https://www.fa-mag.com/news/big-short-s-eisman-is-shorting-tesla-for--execution-problems-40016.html), [Tesla's January 2020 delivery report](https://ir.tesla.com/press-release/tesla-q4-2019-vehicle-production-deliveries) and [February 2020 coverage](https://www.fa-mag.com/news/big-short-s-eisman-ends-bet-against-tesla--calling-it-cult-like-53933.html) | Execution concerns motivated the short. Tesla later reported 50% annual delivery growth. Eisman said he had closed the position. These sources establish neither a precise realized loss nor a causal explanation of the exit. | Even an eventually correct idea can lose within a specific contract's lifetime. Check price, available size and financing needs independently of the sports thesis. Never assume the ability to wait. |

**Access and attribution.** We watched selected passages of the three linked housing, 2027 investing and December 4 YouTube episodes, checked their auto-generated transcripts, played portions of the public housing and portfolio Substack previews and read accessible text. The rate comparison also uses [June audio transcript excerpts](https://podscan.fm/podcasts/the-real-eisman-playbook-2/episodes/google-raises-85-billion-and-the-market-finally-wakes-up-the-weekly-wrap) and [September excerpts](https://podscan.fm/podcasts/the-real-eisman-playbook-2/episodes/is-openai-the-achilles-heel-of-the-us-economy-the-weekly-wrap). Podcast and video clocks can differ. Paid sections, the complete channel archive and private holdings were outside the evidence. Eisman did not propose, endorse or validate this NBA method.

### Stage 1 · Five perspectives

| Perspective | Position and evidence | Question unique to this view |
| --- | --- | --- |
| Practitioner | A quote has a side, a size and an expiry. A correct estimate still loses if the entry price consumes the difference. See the [Micro rulebook](https://www.cmegroup.com/rulebook/CME/I/26.pdf). | Was that same side still available for one contract after a person had time to check the inputs? |
| Academic | Selecting the best-looking row changes the error distribution. [Novy-Marx](https://www.nber.org/papers/w21329) shows how choosing combinations of signals can reward noise in backtests. | Does the selection rule beat a fixed alternative on later dates when all misses and passes remain visible? |
| Skeptic | Common data and related models can produce the same wrong answer. The six joint direction misses in the replay below are directly observable. | What independent evidence could overturn the favorite interpretation? |
| Economist | A buyer could pay for protection against a separate risk. An apparent difference might also compensate a liquidity provider for inventory risk or trading against someone with faster information. [CME describes potential uses](https://www.cmegroup.com/articles/faqs/faq-cme-fspi-sports-index-futures-and-methodology.html), but we lack participant data. | Who would willingly take the other side at this price and why would the difference persist after costs? |
| Historian | Seasonal effects fooled observers in Eisman's retrospective account. In a [study of NBA absences](https://www.sciencedirect.com/science/article/pii/S1544612315000227), opening biases largely disappeared by the close. The venue, years and payoff differ here. | Would the effect still exist at the time this analyst could act on the news? |

### Stage 2 · Where the arguments clash

- **Conviction versus updating.** A price move alone need not invalidate a basketball thesis. A changed lineup can invalidate its premise even if the price has barely moved. Keep the original forecast, then score the revised forecast separately using only information actually available at revision.
- **Matched cases versus small samples.** Comparing like schedules removes a confounder. Each extra condition also reduces the sample. Report unfiltered results and support counts alongside any subgroup. Six four-week blocks leave little room for further slicing.
- **Quality versus price.** A model can beat a zero-change baseline while adding nothing to the information in the bid and ask. Price taking, available size and additional costs decide what remains. A midpoint can benchmark a forecast but cannot establish an entry.
- **Diversification versus shared games.** Opposing positions in a single matchup can rely on the same result. Adjacent maturities can overlap. Count shared fixtures before interpreting the number of ranked teams.
- **Waiting versus a fixed deadline.** Equity investors can wait for a change in sentiment. An NBA holder through settlement depends on the published final value. A sale before expiry would require a forecast of another futures price and its exit costs.

The practitioner has the strongest evidence for the payoff calculation. Inferring a predictable risk premium from investor psychology or a mortgage analogy is the weakest claim. All five perspectives need the price and forecast to refer to the same contract and time. The largest blind spot is which observations are missing when demand is one-sided or news is moving quickly. The decisive question is whether a forecast improves on the contemporaneous market for those same fixings after the operator's actual delay and costs.

### Stage 3 · An experiment on all 30 teams

The pre-existing basketball test was already visible when we proposed this analysis. We used the 2025–26 test rows in [windows.csv](../data/windows.csv) and the archived game paths. For each start date we selected the single largest absolute difference between Paired and Adjusted across all 30 teams. We kept the two horizons separate. There were no ties for the largest gap. We also set the game contributing most in the direction of Paired's forecast to zero and scored the changed forecast against the same full outcome. The selection is based on disagreement. There were no prices with which to backtest an EV ranking.

| Measure | 7 days | 28 days |
| --- | ---: | ---: |
| All team windows | 720 | 180 |
| Correlation of Paired and Adjusted signed errors across all rows | 0.99752 | 0.99512 |
| Selected starts | 24 | 6 |
| Washington selections | 14 | 5 |
| Selected rows agreeing on direction | 24 | 6 |
| Paired farther from zero | 24 | 6 |
| Both missed the direction | 6 | 0 |
| Paired closer than Adjusted | 13 | 3 |
| Mean absolute error of selected Paired forecasts, points | 155.99 | 382.59 |
| Mean absolute error of selected Adjusted forecasts, points | 163.55 | 378.00 |
| Mean absolute error after setting one game to zero, points | 188.68 | 387.28 |
| Forecast direction changed after that stress | 0 | 0 |

[Reproduction](../src/compare_windows.py) checks the pinned hashes. Run `PYTHONPATH=src python -c 'from compare_windows import selection_study; print(selection_study())'` in the project environment. [Regression tests](../tests/python/test_compare_windows.py) pin the concentration, correlations, direction misses and stress results. We independently matched both modeled totals for all 900 rows to less than 0.00000001 point.

**Why Washington kept appearing.** The models share box scores, opponents and much of their structure. They also subtract the same realized outcome when computing error. High error correlation illustrates shared misses without establishing why they occur. Paired estimates a team strength difference. Adjusted separately estimates own and opponent effects. Writing those two effects as a common part plus or minus a difference makes the distinction visible. With the [same penalty of 12](../src/forecast.py), the two squared coefficients sum to twice the squared common part plus twice the squared difference. That pulls extreme team estimates toward the league more strongly.

As an additional check, rank by absolute gap per scheduled game. Washington still leads on 13 of 24 weekly dates and all six four-week dates. For every selected Washington fixture, subtract the opponent's signed Paired-minus-Adjusted gap from Washington's and divide by two. This isolates the part where the two sides move oppositely. Summing within windows and averaging across Washington picks accounts for −27.03 of the −33.86 weekly gap and −87.95 of the −111.50 four-week gap. A persistent modeling difference can create a familiar name at the top of a screen. We have no price evidence of a Washington anomaly.

**What changes for the user.** Keep the original model estimate. Show the price needed to break even, the cushion in points and any ranked opponents sharing games. Replacing one projected game contribution with zero measures dependence on that assumption. A favorable estimate can cross the break-even price without reversing the team's overall forecast direction. The stress calculation never changes the ranking.

### What a scanner row means

The short window is 1–7 calendar days to the fixing. The longer window is 8–28. The [weekly Micro and monthly Micro](https://www.cmegroup.com/rulebook/CME/I/26.pdf) use $0.10 per point. The [standard monthly](https://www.cmegroup.com/rulebook/CME/I/25.pdf) uses $10. Weekly dates are Tuesdays. For monthlies choose the confirmed first trading day of the next month from the weekday candidates. The website cannot verify listings, holiday exceptions or publication delays. Both products target a 9 a.m. Chicago fixing. The daily mark dispute in [Markets](MARKETS.md) is a separate issue.

For a single product and date, let F be the estimated fixing, M the dollars per point, B the bid, A the ask, D the total dollar fees and S the extra slippage in points. We estimate F from the prior rebuilt close plus scheduled game contributions before the fixing. Assume timely results, unchanged scoring and no unmodeled awards. Prices are entered by the user and may be hypothetical.

```text
long net   = (F − A − S) × M − D
short net  = (B − F − S) × M − D
long + short = (B − A − 2S) × M − 2D
```

The third line is a useful check. A valid bid below the ask and nonnegative costs cannot make both sides positive. The spread enters once. The scanner uses the same costs for either direction. Enter total expected commissions, exchange and settlement charges and any additional dollar costs you want included. Margin liquidity and financing are not estimated. Dollar results can only be read as conditional expected values if F estimates the mean official fixing and the entered prices and costs are attainable. Prices from incomplete or crossed pairs receive no rank. A zero or negative best side is a pass. A zero-game row depends entirely on the rebuilt close. The scanner has no official starting level or live updates.

Manual input is transient. The two timestamps record when each side was typed. They say nothing about when an exchange or broker observed the prices. Quotes never enter the automated [paper journal](PAPER.md). We cannot use the scanner as a record of a trade or evidence of execution. The site suppresses the prior day's ranking when an Eastern date rolls over. It does not extrapolate beyond 28 days, price a June contract outside the window or assume a sale before expiry.

### Stage 4 · Peer review and decision

Scores below are the research chat's judgment of evidence quality. They have no statistical meaning. The group graded its own work B+ and identified an excess of skepticism and an anchoring risk from studying a famous short seller. We tested both directions symmetrically.

| Finding | Support and challenge | Review |
| --- | --- | ---: |
| Forecast direction and net value answer different questions | Practitioner and economist have the payoff identity. Actual attainable prices remain unknown. | 10/10 |
| Two related forecasts cannot be treated as independent votes | Academic and skeptic have the measured error correlations. A second model may still improve accuracy in a suitably designed test. | 10/10 |
| Maximum disagreement concentrates on Washington in this sample | Skeptic has the counts. Practitioner could reasonably expect genuine exposures to cluster too. | 9/10 |
| Changing one game's contribution is useful for explanation | The historical exercise failed to improve mean error. Whether the diagnostic helps select trades remains untested. | 8/10 |
| Matched comparisons and written invalidation conditions transfer to this workflow | Practitioner and historian support the discipline. Its incremental economic benefit is unknown. | 8/10 |

**Council decision.** The architect favored an exact-date comparison using the existing cost engine. The skeptic challenged whether any ranking was justified without official values. The pragmatist favored entering costs once and making a batch of 30 quotes easy to review. The critic highlighted stale one-sided edits and mismatched expiry risk. We kept a visibly hypothetical ranking, isolated separate price lists by contract and fixing, and excluded manual quotes from the automated study. The strongest dissent rules out a verified opportunity list under current conditions.

**What would change the conclusion.** The missing sixth voice is a portfolio risk analyst. Shared games are observable. Common injury exposures and price correlations are still unknown. The weakest link is the idea that a scenario surviving one favorable game going to zero deserves a higher ranking. To test that claim, freeze the selection rule before seeing new outcomes and compare the best net row with and without the stress filter against abstention. Keep comparable quote coverage, review time and costs fixed. Include empty days, rejected quotes and repeated teams. Report matched outcomes by whole issuance date, with separate short and longer windows. Replicate on later dates.

A separate basketball experiment could compare the original morning estimate against a timestamped lineup revision in one-game windows. Record the expected effect on specific stats and its invalidation condition before tip. Test forecast loss first. A trading conclusion would additionally require permitted time-stamped prices, sizes after decision delay, official starting levels and final settlements. No approval for real orders is implied.
