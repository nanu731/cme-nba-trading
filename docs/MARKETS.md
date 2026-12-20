# What an NBA futures price means

**Research status on December 20, 2026.** The first CME NBA trade date was December 15. No initial NBA contract had yet reached scheduled expiry. No authorized historical order book or completed contract replay was available for this study. The [basketball experiment](SPEC.md) measures changes attributable to games. A profitable futures strategy remains untested.

## Identify the contract

CME listed futures on all 30 teams on Globex on December 14 for the next trade date, with trades also eligible for clearing through ClearPort. The exchange's [launch notice and tables](https://www.cmegroup.com/notices/ser/2026/11/ser-9835.pdf) give the codes and maturities. The [subsequent filing](https://www.cftc.gov/filings/orgrules/rules12152670557.pdf#page=2) confirms launch.

For Boston, `NBABOS` identifies the underlying index. Each root below identifies a family of contracts. Match the exact security ID, year, month and expiry in the dated instrument definition before matching a quote. A weekly digit alone is insufficient.

| Contract | Boston root | USD per point | Trading ends and scheduled cash fixing, Central time |
| --- | --- | ---: | --- |
| Standard monthly | `BOSB` | 10.00 | 9 a.m. on the first trading day of the next month |
| Micro monthly | `BOSBM` | 0.10 | Same as standard |
| Micro weekly | `BOS1B` through `BOS5B` | 0.10 | 9 a.m. on Tuesday of the following week |

Two serial months from October through May plus a June contract were specified for each size. Initial months were December 2026, January and June 2027. The initial Micro weeklies covered weeks 4 and 5 of December and weeks 1 through 3 of January. Outright quotes and daily marks move in one-point increments. Final settlement precision is 0.01 point. At the seasonal base of 7,500 the corresponding exposures are $75,000 and $750. A one-point move has 100 times the dollar effect in a standard contract.

**Access.** [Chapter 25](https://www.cmegroup.com/rulebook/CME/I/25.pdf) and [Chapter 26](https://www.cmegroup.com/rulebook/CME/I/26.pdf), rules 2502.J–K and 2602.J–K, prohibit trading in Argentina, Brazil, Canada, China, Hong Kong, India, Japan, Korea, Malaysia, Mexico, Singapore, Switzerland (institutional exception) and Taiwan. Other restrictions can apply to a person directly or indirectly. Check current rules, jurisdiction, broker support, permissions and house margin for the specific expiry. No account eligibility was checked.

## Three different prices and clocks

1. **Executable price.** A buyer pays an available ask and a seller receives an available bid, subject to size and latency. Last trade and midpoint are descriptive. [CME's trading schedule](https://www.cmegroup.com/markets/trade-24-7) has Globex maintenance Monday–Friday 4–4:02 p.m. and Saturday 2–4 a.m. CT. Weekend and holiday trades can carry the next business day's trade date. Retain UTC timestamps, Chicago local time and exchange trade date separately.
2. **Daily futures mark.** CME filed **09:59–10:00 CT** as the normal NBA settlement window for the December 15 launch. Its FAQ still links to a different procedure. The [evidence below](#daily-settlement-evidence) establishes the filed terms. The method actually used for any given mark remains unverified.
3. **Final cash settlement.** At expiry, [Rule 2503.A](https://www.cmegroup.com/rulebook/CME/I/25.pdf#page=2) and [Rule 2603.A](https://www.cmegroup.com/rulebook/CME/I/26.pdf#page=2) use the **09:00 CT official index close** on the scheduled fixing date above. If unpublished that date, determination moves to the next day the index is published. Record the actual release and final settlement separately from scheduled termination. The price can be negative. Use point changes because percentage returns break down near zero.

[FutureSports publishes the prior calendar day's close at 09:00 CT](https://futuresports.com/docs/fspi-index-calculation-and-publication-schedule.pdf#page=2) every day, including weekends and holidays. Only a contract due to expire uses that release for its scheduled final fixing. A Monday game completed and marked official strictly before Tuesday's cutoff can enter Tuesday's fixing even if it runs past midnight. A game still unofficial at the cutoff misses it. Similarly, inspect games between month-end and the next trading day. Never truncate at month-end automatically. See [scoring, corrections and the earlier milestone cutoff](MECHANICS.md).

**Version check.** [Guide v1.01, Appendix C](https://futuresports.com/docs/fspi-nba-team-index-methodology-guide.pdf#page=21) describes an amended table at launch and recalculated prelaunch history. [Filing 26-635](https://www.cftc.gov/filings/orgrules/rules12152670557.pdf) specifies December 31, 2026 for a methodology amendment. Its public appendix is redacted. Reconcile these dates with [administrator notices](https://futuresports.com/governance/announcements) before certifying later settlements. The filing alone does not establish a second set of weights.

## Daily settlement evidence

**December 20, 2026 follow-up.** Each CFTC product record below shows “Certified” on November 30. Each links to a copy of CME's self-certification 26-464. [Page 6](https://www.cftc.gov/filings/ptc/ptc11302660247.pdf#page=6) identifies Appendix G as the daily procedure. We compared the text on PDF page 20 across all seven records. It was identical.

| NBA contract | CFTC product record | Filed procedure |
| --- | --- | --- |
| Standard monthly | [68782](https://www.cftc.gov/IndustryOversight/IndustryFilings/TradingOrganizationProducts/68782) | [Appendix G](https://www.cftc.gov/filings/ptc/ptc11302660247.pdf#page=20) |
| Micro monthly | [68783](https://www.cftc.gov/IndustryOversight/IndustryFilings/TradingOrganizationProducts/68783) | [Appendix G](https://www.cftc.gov/filings/ptc/ptc11302660248.pdf#page=20) |
| Micro week 1 | [68776](https://www.cftc.gov/IndustryOversight/IndustryFilings/TradingOrganizationProducts/68776) | [Appendix G](https://www.cftc.gov/filings/ptc/ptc11302660203.pdf#page=20) |
| Micro week 2 | [68775](https://www.cftc.gov/IndustryOversight/IndustryFilings/TradingOrganizationProducts/68775) | [Appendix G](https://www.cftc.gov/filings/ptc/ptc11302660201.pdf#page=20) |
| Micro week 3 | [68780](https://www.cftc.gov/IndustryOversight/IndustryFilings/TradingOrganizationProducts/68780) | [Appendix G](https://www.cftc.gov/filings/ptc/ptc11302660245.pdf#page=20) |
| Micro week 4 | [68774](https://www.cftc.gov/IndustryOversight/IndustryFilings/TradingOrganizationProducts/68774) | [Appendix G](https://www.cftc.gov/filings/ptc/ptc11302660202.pdf#page=20) |
| Micro week 5 | [68781](https://www.cftc.gov/IndustryOversight/IndustryFilings/TradingOrganizationProducts/68781) | [Appendix G](https://www.cftc.gov/filings/ptc/ptc11302660243.pdf#page=20) |

Appendix G sets three tiers for normal daily settlement.

1. For each contract month, round the volume-weighted average price of all Globex trades from 09:59:00 to 10:00:00 CT to the nearest tradable tick.
2. With no trades in that minute, use the last trade or prior daily settlement to choose between the Globex bid and ask during the window.
3. With neither trades nor quotes for the entire trading day, add the preceding contract month's net change to the contract's own prior settlement.

**Conflicting guidance.** [CME's FAQ](https://www.cmegroup.com/articles/faqs/faq-cme-fspi-sports-index-futures-and-methodology.html) covers the NBA. Question 22 still links to the [October 23, 2026 procedure](https://cmegroupclientsite.atlassian.net/wiki/spaces/EPICSANDBOX/pages/1962835973). For the lead month, the contract expected to be most active, it uses the 09:14–09:15 CT Globex volume-weighted average rounded to the nearest tick. With no trades it uses the bid/ask midpoint, then the FSPI index checked against Globex if two sides are unavailable. For back months it checks the index against Globex and adjusts to the bid or offer. It gives no NBA effective date.

**Limits on reconstruction.** [CME Rule 813](https://www.cmegroup.com/rulebook/CME/I/8/8.pdf#page=18) sets daily marks each business day. Paragraph 7 requires a common settlement for equivalent standard and Micro maturities. Appendix G does not specify how the two order books contribute, which preceding month applies to a weekly contract or how to handle an empty window after earlier activity. Staff may set an alternative price if calculation fails or anomalous activity distorts the result.

Until CME confirms the procedure by product and date, keep the method unresolved. Use only permitted official marks for historical settlement, never as fills or proof of liquidity. See the [review of later filings](RESEARCH.md#source-conflict-and-corrections).

## What could move a price?

For a same-season fixing, use [CME's expected accumulation framework](https://www.cmegroup.com/articles/faqs/faq-cme-fspi-sports-index-futures-and-methodology.html), with every term measured in index points.

```text
model settlement = last available official close
                 + estimated contributions still awaiting publication
                 + expected remaining play and results through fixing
                 + expected eligible awards and corrections
market residual  = contemporaneous midpoint − model settlement
```

Keep those four inputs disjoint. If starting with a live indicative level, remove the plays already counted from the forecast. If a reset intervenes, begin the new season at 7,500. A fixed 7- or 28-day projection fits only the games in its own window. Recompute the game set for each contract.

A contract can fall after a win if buyers had priced in a larger contribution. The change in expected settlement reflects how actual play differed from expectations **plus** any revision to the forecast for remaining games. A roster announcement can change that forecast on an idle day. The residual may reflect compensation for risk, thin liquidity, stale information or model error. There is no way to buy and store a team's performance to lock in the gap.

The [NBA scoring table](https://futuresports.com/docs/fspi-nba-team-index-methodology-guide.pdf#page=13) makes several predictions testable.

| Component | Expected contribution | Effect of a one percentage point probability increase, holding other terms fixed |
| --- | --- | ---: |
| Regular result with win probability p | 100p − 50 | +1 point |
| Playoff result conditional on playing, win probability p | 125p − 25 | +1.25 points |
| Qualification if resolved by fixing, probability q | 300q − 150 | +3 points |
| Finals title awarded by fixing, probability r | 750r | +7.5 points |

The statistics matter independently. Each point of expected scoring margin contributes two index points. A win probability alone leaves out margin, assists, blocks, rebounds, steals and turnovers. A longer playoff run changes the number of games as well as the awards. Simulate qualification, matchups, series length and milestones together. Conditional on a playoff game occurring, a 50% win chance alone yields +37.5 result points before statistics. A team can gain expected value from another game even without improving its odds.

## Proposed tests once prices are available

These are hypotheses. [Dare, Dennis and Paul](https://doi.org/10.1016/j.frl.2015.02.004) found that NBA player absence biases in opening betting lines largely disappeared by closing. [Lee, Lee and Lee](https://doi.org/10.1016/j.jbef.2026.101259) found short-lived underreaction in sports event contracts without robust profits under conservative costs. Both concern different payoffs. They motivate testing how much price movement remains **after** information becomes usable.

| Test | Prediction and comparison | What would weaken it |
| --- | --- | --- |
| Public lineup change, minutes | Timestamp the first public status change received. Recompute expected minutes and game statistics. Test whether the next five minutes of weekly quote changes still follow the forecast revision after execution delay. Match unchanged-status windows by time to tip and spread. | The move precedes receipt, appears only in old last trades, or vanishes on executable quotes. |
| One game through weekly expiry | When only one game remains, compare the market-implied remaining points with a model using only win probability and expected margin, then add the other statistics. Compare errors against the official fixing. | Added terms fail to reduce held-out error or the gap fails to cover costs. |
| Next month versus front month | Compare simultaneous far-minus-near prices against expected points earned **between** fixings. Test whether opponent strength, rest and a multi-game absence improve on simple team form in that interval. | Improvement disappears after holding game count fixed, excluding copied marks or charging for both legs. |
| June versus shorter maturities | Test whether revaluing playoff probability, conditional game count and title chances jointly predicts subsequent spread changes better than extrapolating regular-season form. | Results depend on one exceptional team or a single postseason. Wait for independent seasons to measure repeatability. |

For the first economic test, freeze one Micro weekly rule before inspecting outcomes. At a fixed time before the sole remaining game's scheduled tip, use only information then received. Skip windows containing unresolved rule changes or awards. Record every eligible contract, missing book and rejected decision. Benchmark settlement forecasts against the contemporaneous midpoint and unchanged index. Measure forecast error separately from dollars earned by crossing the book. Treat the remaining tests as exploratory until separately validated.

## Price needed to cover costs

For one contract, let `m` be dollars per point, `V` the forecast fixing and `C` all remaining dollar costs including entry and settlement fees, slippage beyond the quote and any funding charge. Break-even for a long requires an ask at or below `V − C/m`. For a short it requires a bid at or above `V + C/m`. Round the first down and second up to valid ticks. A positive estimate can still lose money.

| Exit | Long net dollars | Short net dollars |
| --- | --- | --- |
| Hold to official fixing S | m × (S − entry ask) − C | m × (entry bid − S) − C |
| Exit early with round-trip costs R | m × (exit bid − entry ask) − R | m × (entry bid − exit ask) − R |

Using bid and ask already charges the spread. For early exits forecast the exit quote, since the fixing may still be far away. With two maturities, buying the far contract and selling the near costs `far ask − near bid` in points before fees. Closing both realizes `far bid − near ask`. Model missing or partial fills on either leg.

**Illustrative U.S. nonmember round trip, two Globex trades.** [Launch fees, Exhibit 3](https://www.cmegroup.com/notices/ser/2026/11/ser-9835.pdf) were $0.15 Micro and $5 standard per side. Applying [Robinhood's published non-Gold futures commission](https://cdn.robinhood.com/assets/robinhood/legal/RHD_Fee_Schedule.pdf) of $0.75 and the [NFA assessment](https://www.nfa.futures.org/faqs/members/nfa-assessment-fees.html) of $0.01 per side through June 2027 gives the following arithmetic before spread, slippage and funding.

| Size | Two sides in dollars | Points to cover fees | Minimum favorable whole ticks between fills |
| --- | ---: | ---: | ---: |
| Micro | 2 × (0.15 + 0.75 + 0.01) = 1.82 | 18.2 | 19 |
| Standard | 2 × (5 + 0.75 + 0.01) = 11.52 | 1.152 | 2 |

These are fee scenarios. Confirm [current fees](https://www.cmegroup.com/company/clearing-fees.html) and product availability. For expiry, substitute actual delivery and broker settlement charges for exit trading costs. The launch schedule separately lists nonmember delivery at $0.05 Micro and $2 standard.

## Evidence and access

- **Benchmark history.** [FutureSports](https://futuresports.com/governance/announcements/fspi-nba-team-indexes-commence-publication) requires a license. The [December benchmark fee list, p. 11](https://www.cmegroup.com/market-data/files/benchmark-data-fee-list-december-2026.pdf#page=11) lists $0 for FSPI data licenses and feed per league. Verify delivery, historical coverage and permitted use. The benchmark cannot establish a historical bid or ask.
- **Website display.** [CME's online policy](https://www.cmegroup.com/articles/2026/update-to-our-market-data-online-access-policy.html) describes delayed hourly snapshots for signed-out visitors and ten-minute delayed prices with free registration. [CME data terms](https://www.cmegroup.com/trading/market-data-explanation-disclaimer.html) restrict collection, software and model use, and redistribution. Exclude website data from software, training and public artifacts.
- **Futures history.** No openly reusable free NBA quotes archive was verified. [CME DataMine](https://www.cmegroup.com/market-data/real-time-and-historical-data.html) is a purchase route outside this study. [Databento](https://databento.com/docs/datasets/glbx-mdp3) advertises CME futures coverage and [limited signup credits](https://databento.com/docs/faqs/usage-pricing-and-data-credits) with [billing requirements](https://databento.com/blog/why-payment-information-required). NBA-specific records, usage rights and zero-cost availability remain unverified. No signup or purchase was made.

For a permitted replay, retain instrument definitions, both sides and sizes, trades, halts, feed gaps, exchange and receipt times, contemporaneous forecast inputs, settlement releases and dated fees privately. Reject stale, crossed or missing entry books. Check depth again after realistic delay. An unfilled exit leaves exposure open. Report unresolved positions and stress liquidation instead of dropping losses.

Track daily variation margin, simultaneous team and opponent exposures, peak collateral need, drawdown and worst loss. Stress wider spreads, publication delays, margin increases and halts. [Futures losses can exceed deposits](https://robinhood.com/us/en/learn/articles/sports-performance-index-futures/). A favorable final fixing cannot rescue a position liquidated beforehand.

Report coverage, fill rate, net dollars per eligible decision and per fill, and results under worse costs. Test forward in chronological order. Keep opposing teams and overlapping maturities together when resampling calendar blocks at least as long as the exposure. A confidence interval based on one contract or one season cannot establish persistent profitability.
