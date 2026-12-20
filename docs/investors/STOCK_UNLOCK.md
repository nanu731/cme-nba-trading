# Stock Unlock · A calculator with a visible chain of assumptions

**December 20, 2026.** Stock Unlock's most useful feature for an expiring sports future is the ability to change assumptions and see what price follows. Courtline implements the inverse. At a given bid and ask, what average change in the team index would cover all the entered costs? The user can change a quote or fee and see the cutoffs and scenarios move while the basketball estimate stays fixed. The official starting score, actual tradability and execution costs remain unconfirmed.

## What was inspected

| Evidence | Observation | Transfer and limit |
| --- | --- | --- |
| Signed-in [home page](https://stockunlock.com/home) | Historical scores, individual scores, comparisons and the calculator are distinct entry points. Trending names and widely followed names have their own displays. | Separate forecast, scenario and outcome. Popularity did not enter Courtline's model. No private positions, notifications, watchlists or broker flows were examined. |
| Signed-in [AAPL example](https://stockunlock.com/valuation/?initialTicker=AAPL) and [public description](https://www.stockunlock.com/dcf.html) | The starting metric can be customized. The view differentiates a historical starting assumption from analyst estimates and shows growth, decay, years, exit multiple, required return, dividends and share changes. The output pairs a target price with a calculation and a projected return. | Show the starting score, games included, point change and break-even levels together. The explicit end date replaces the terminal-value assumption. A contract has no company cash flow. No inputs were saved, no new subscriptions were started and no other ticker was loaded into the calculator. |
| [Stock Scores development history](https://www.stockunlock.com/stock-scores-story.html) | The developers describe dividend scores jumping over time, companies changing industries and ratios performing differently across periods. They moved to versioned rules. The claims about historical accuracy come from the vendor. | Pin the model and rule vintage. Treat a roster change, qualification award, amended scoring rule or rescheduled game as a possible break in comparability. Replaying corrected data today cannot guarantee what a trader knew then. |
| [Y Combinator founder record](https://www.ycombinator.com/companies/stock-unlock) and [Pronk review](PRONK.md) | Pronk helped build the product. His checklist informed the scoring tool. | Count the tool and the endorsement as related evidence. Scoring stocks does not validate forecasting an NBA benchmark. |

The study covered the public product descriptions and one on-screen calculation workflow. The displayed stock quote and calculator output were not independently verified. The tab went back to Home. The calculator displayed two of three uses remaining after opening. The prior count was unknown.

## Stage 1 · Five perspectives

| View | Position | Strongest evidence | Distinct question |
| --- | --- | --- | --- |
| Practitioner | Start with the contract and its two prices. Put the assumptions beside the answer so one input can be challenged at a time. | Signed-in calculator and [pricing tests](../../tests/node/test_pricing.mjs) | Which change flips the apparent gain? |
| Academic | A scenario can be helpful even if it never predicts the next trade. Check interval width and misses together before calling a range accurate. | [Gneiting and Raftery](https://sites.stat.washington.edu/raftery/Research/PDF/Gneiting2007jasa.pdf) | What penalty follows a large miss outside the band? |
| Skeptic | An automatically filled input can anchor the analyst. Blank fees and missing quotes should stay blank until supplied. | [Scanner rejection cases](../../tests/node/test_scanner.mjs) | Could an empty field silently turn into a zero cost? |
| Economist | A convenient tool can sell subscriptions without generating excess returns. The vendor's objectives differ from the analyst's. | The [feature tiers](https://www.stockunlock.com/dcf.html) put saved work and notifications behind paid plans | Does the next feature change a decision or just increase engagement? |
| Historian | Revisions can improve a reconstruction without improving an issued forecast. Keep original predictions separate. | [The vendor's historical account](https://www.stockunlock.com/stock-scores-story.html) and [our sealed records](../FORWARD.md) | Can the result be recreated from the vintage actually available? |

## Stage 2 · Conflicts

The practitioner wants convenient defaults. The skeptic points out that history can anchor a forecast after the underlying situation changes. Autoload the dated team forecast but require explicit quotes and costs. The academic wants enough examples for each scenario. The historian objects when pooling crosses a rule change. Restrict the target to regular-season game points and show the dates and coverage. The economist sees a reason to promote recurring alerts. The practitioner cannot act on a notification if the quote is gone.

The strongest test is the arithmetic and its independently calculable checks. The weakest claim is that a friendlier interface improves realized performance. All five want traceable assumptions. None observes how often a user searches for settings until a desired answer appears. The resolving test would compare decisions and mistakes on the same complete quote set, with frozen settings and randomly ordered views.

## Stage 3 · Worked sensitivity check

The appeal of a valuation calculator is seeing exactly which assumption has to change. In the following **synthetic** example the team starts at 7,500, with two games left, a 7,513 bid and 7,515 ask. Assume $0.30 total fees and two points of slippage for this arithmetic exercise. These are invented test inputs, unrelated to actual fee schedules, prices or trades.

| Change from the first row | Cost in points | Average needed to break even long | Average needed to break even short |
| --- | ---: | ---: | ---: |
| Micro, two games | 5 | +10 | +4 |
| One game remains | 5 | +20 | +8 |
| Starting score 7,510 | 5 | +5 | −1 |
| Standard, same hypothetical dollar fee | 2.03 | +8.515 | +5.485 |

For the Micro, five cost points combine three fee points and two slippage points. On the standard contract the same artificial fee costs 0.03 points. The range between the two cutoffs has width equal to the spread plus twice the one-position cost, divided by games. Each separate scenario pays the cost once. See [CME Chapter 25](https://www.cmegroup.com/rulebook/CME/I/25.pdf) and [Chapter 26](https://www.cmegroup.com/rulebook/CME/I/26.pdf).

| Finding by reliability | Support and challenge | Confidence |
| --- | --- | --- |
| 1. Fewer games magnify a fixed price difference per game. | The practitioner can verify it directly. The skeptic excludes zero games. | 10/10 conditional on the inputs |
| 2. Moving the starting level shifts both cutoffs equally. | Arithmetic supports it. A delayed official publication may also change which games count. | 10/10 at fixed schedule |
| 3. Rule and forecast versions matter. | Vendor examples and frozen forecasts support the historian. Unissued versions are unavailable. | 9/10 |
| 4. Matching counts helps explain a specific fixing. | The practitioner can trace the comparison. The [academic score](../RANGES.md) shows mixed performance. | 7/10 for interpretation |
| 5. More configurable valuations improve decisions. | The product offers flexibility. Tuning to an answer can harm judgment. | 3/10 without controlled testing |

The hidden connection is that a wrong starting level can mimic a strong view about tomorrow's game. In the third row a ten-point correction halves the long hurdle with no change in the players. Check the official close before treating a model gap as evidence. The frontier question is whether this interface reduces incorrect contract choices and false positives on fresh market observations.

## Stage 4 · Review

**B for product translation.** We saw the relevant controls but did not reproduce the vendor's historical database. Company descriptions and a single default calculation dominate the evidence. A sixth reviewer responsible for market data would insist on separate observation, entry, correction and publication times, plus redistribution rights. The current browser-only calculator deliberately has no quote archive. Verifying the input source and a repeatable execution opportunity remains a prerequisite for a financial conclusion.
