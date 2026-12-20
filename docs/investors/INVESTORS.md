# What the price requires from an NBA team

**Courtline research · December 20, 2026** · [Open the scanner](https://cme-nba-trading.pages.dev/#scanner) · [Read the short version](https://cme-nba-trading.pages.dev/research#investors) · [Model results](../PERSISTENCE.md) · [Scenario results](../RANGES.md)

A good team can be too expensive even when the basketball forecast is right. My hypothesis is that a lasting change in who plays can move expected index points faster than a team model adjusts. For that to create a trading opportunity, the quote would also have to adjust slowly, enough games would have to remain, and the difference would have to survive costs. Only the basketball part is testable here. I kept Paired as the daily model, retained Rotation for the separate forward comparison and rejected the new blend for promotion. The scanner now works backward from a price and shows how a typical forecast miss could reverse the conclusion.

## Research record

The [research chat](https://chatgpt.com/c/6b27635e-5128-83ea-ac5e-3dc710a8895e) retains the full response. It reported six research assignments including a market-maker challenge. The chat could see only the title of the [supplied instructions](https://docs.google.com/document/d/1FW_lU06dN5511W6rb7pGloayd_VbbzzeMtRgZ1hNLzo/edit?tab=t.0). I read the document through Drive and included the four stages in the request. The chat relied on accessible text and video metadata. A second pass here checked primary materials and timed captions, reviewed the signed-in Stock Unlock example, and ran the experiments below. Coverage varies by source. The separate reports list the exact passages, evidence, failures and gaps. These are our interpretations. None of the creators endorsed this strategy.

I used find-skills to check the [skills directory](https://skills.sh/) and used the already installed Matt Pocock research workflow to separate the source reviews. ECC coordinated individual assignments and a four-voice council. Three fresh advisers received the same question and context without the working conversation. Separate reviewers later checked the code, claims and calculations. The advisers represent different roles, without an assumption of independent model families.

### What each source contributed

| Source and full study | Transfer to the scanner | What we rejected or tested |
| --- | --- | --- |
| [Steve Eisman](../RESEARCH.md#steve-eisman-and-the-manual-scanner) | Compare like-aged exposures, trace the catalyst, name a failure condition and look for the same risk under multiple names. | A cheap price cannot rescue a broken thesis. His mortgage, rates and Tesla cases also show how timing and thresholds can fail. Zeroing one projected game missed all six shared direction errors in our earlier selected-week study. Keep that scenario as a warning only. |
| [Aswath Damodaran](DAMODARAN.md) | Hold the other inputs fixed and solve for one unknown. Translate each basketball story into games, statistics and a required contribution. | The index fell for 43 winners in 6,150 games. Even with perfect knowledge of who won, using prior winner and loser averages missed by 46.03 points RMSE per team-game in 2025–26. A quote does not identify a unique win probability. |
| [Joseph Carlson](CARLSON.md) | Follow the conversion from a headline measure to the outcome that pays. Ask who lost the minutes that the new starter gained. | In 496 weekly cases with fewer misplaced minutes, final index error improved 246 times. In the longer test it improved 45 times out of 98. Keep Depth as a diagnostic. |
| [The Patient Investor channel](PATIENT.md#what-the-channel-actually-teaches) | Treat a disappearing price as a missed observation and reassess the premise when the remaining time changes. | Refreshing Paired at the start of the same target week beat a forecast issued 21 days earlier in 19 of 21 weeks in each season. Form also improved. We cannot infer that waiting would improve the entry price. |
| [Colin Twiggs’ website](PATIENT.md#what-colin-twiggs-does-differently) | Keep the original indicator, dates, alternatives and exceptions in view when a rule changes. We found no basis to merge the two sources under one author. | A retrospective revision tested through the month of revision still needs later evidence. This also applies to our own familiar test season. |
| [Daniel Pronk](PRONK.md) | Separate long-term potential from the amount already priced in. Check whether two attractive names repeat a common driver. | The standard deviation of the difference between opponents' single-game errors was 192.18 points in 2025–26 versus 136.79 if treated as independent. The scanner flags opposite directions on shared games. |
| [Stock Unlock](STOCK_UNLOCK.md) | Keep assumptions and results together. Show the effect of changing a cost, entry price or game count while keeping the model fixed. | Pronk co-founded the product. These are related perspectives. Corporate discount rates, perpetual growth, popularity and vendor scores have no role in calculating an NBA fixing. |

## 1 · Five perspectives

| View | Core position | Strongest evidence | Distinct question |
| --- | --- | --- | --- |
| Practitioner | First identify the contract, exact date and eligible games. A forecast covering one extra game can make a gap look real. | [CME standard](https://www.cmegroup.com/rulebook/CME/I/25.pdf) and [Micro](https://www.cmegroup.com/rulebook/CME/I/26.pdf) rules | Would a delayed publication or a game already played change what remains? |
| Academic | Selecting a few large gaps changes the sample. Compare every team and retain the original calendar blocks. | [Novy-Marx on multiple signals](https://www.nber.org/papers/w21329) and [our selection results](../PERSISTENCE.md) | Is the result still there without its best month or most frequent team? |
| Skeptic | The market can know about an injury or a finished game before a daily forecast does. A large model gap can signal stale inputs. | [The timing replay](PATIENT.md) and [publication limits](../RECONCILIATION.md) | Which headline, correction or lineup did the price see first? |
| Economist | A quote can compensate someone for inventory, funding or exposure to faster information. The quoted midpoint cannot uniquely identify an opinion about tomorrow's box score. | [Glosten and Milgrom](https://www.sciencedirect.com/science/article/abs/pii/0304405X85900443) give a mechanism for information costs, without an FSPI estimate. | Who has a reason to keep paying the apparent premium? |
| Historian | A profitable-looking historical reconstruction can rely on revised inputs. Team membership, published closes and scoring rules have vintages. | [Depth's timing limits](../DEPTH.md) and [the index history](../MECHANICS.md) | Which version could the analyst have used before the decision? |

## 2 · Contradiction map

| Conflict | Decisive observation |
| --- | --- |
| The practitioner wants fresh lineups. The academic sees lower minute errors without reliable gains in points. | Freeze projected roles, value the displaced minutes and measure final game contributions and error separately. |
| The historian favors patient observation. The economist expects public news to enter the price before we can act. | Keep the *same games* and compare both forecast loss and available price after a fixed delay. Only the first comparison is available. |
| The analyst sees two diversifying names. The skeptic sees the same decisive game twice. | Calculate signed exposure per shared fixture, then measure the whole position at its own fixings. We have tested only the first step. |
| The user wants a ranking. The market maker questions whether all 30 prices could coexist. | Collect contemporaneous quotes, size and observation times independently of rank. Manual entry times cannot establish synchronization. |
| Rotation wins a retrospective comparison. The incumbent alone can supply daily fixture-level forecasts. | Compare sealed forecasts at a common information cutoff. Never fill missing daily player predictions with older sums. |

The strongest evidence is the contract arithmetic and dated numerical replay. The weakest is the assumption that a counterparty responds more slowly than Courtline. All perspectives need point-in-time evidence. Their shared blind spot is the absence of comparable official index vintages and observed size at both sides of the market. **Can a fresh forecast of a durable role change beat the matched quote and still cover costs after a second price check?**

## 3 · Decision and evidence

### How to read a quoted contract

Let B be the reconstructed starting level, k the eligible game count, m dollars per point, and c total fees divided by m plus slippage in points. Let F equal B plus Paired's projected contributions through the day before the assumed fixing. A long breaks even at an average of (ask + c − B) / k per game. A short breaks even at (bid − c − B) / k. Long and short conditional net dollars are m × (F − ask − c) and m × (bid − F − c). No further spread charge applies. Zero games leaves no per-game requirement. No quote or costs leaves no ranking. The assumed publication rule, manual fixing selection and possible amendments remain subject to [contract verification](../MARKETS.md).

**Practice example.** At a rebuilt 7,500 with two games left, 7,513 bid, 7,515 ask and five cost points, the short requires less than +4 per game and the long more than +10. A forecast of +6 loses on both sides. See the [worked sensitivity](STOCK_UNLOCK.md) for the exact assumptions. A stronger club can be the worse purchase. If a completed game's score is missing from B, treating it as another future game distorts both sides.

The chat's market-maker objection changed the interpretation. Quotes are sequential manual observations, entered locally and forgotten on reload. No synchronization, depth or market belief is implied. Keep the official comparison missing. Never turn a hypothetical quote into a paper fill. A late tip, an unverified published close, an unresolved rule or a stale quote blocks an economic conclusion, even when the illustrative arithmetic is positive.

### What the council decided

- **Architect, before consultation.** Keep Paired live and Rotation as a distinct prospective test. Compare a simple, fixed change to forecast strength, then measure downside by exact game count and expose both entry hurdles. First, a trade has one fixing, while earlier experiments used two calendar windows. Second, Paired alone has daily fixture estimates across all 30 teams. Third, a cohort of comparable misses is easier to challenge than a composite investor score. The risk is that pooled historical game errors understate the uncertainty of a selected trade, especially when the opening index is itself reconstructed.
- **Skeptic.** Start with eligible games. A blend hides input age and the original square-root rule can miss persistent injury shocks. Leave a market hurdle unavailable without verified inputs.
- **Pragmatist.** Show cost-inclusive performance per game. Score it against the same fixing, preserving original observation times when an authorized source exists. Keep Rotation beside the same-date comparison only.
- **Critic.** Exclude zero-game hurdles. Inspect coverage by count, check for stale inputs and resist translating pooled errors into odds for a selected team.
- **Resolution.** The council favored Paired for daily operation and a separately scored challenger. It also raised a real objection to any implied-price display without official data. I retained the user's manual practice workflow, explicitly labeling it as conditional on the rebuilt close. Verified market evaluation remains unavailable. No one argued for adding an investor score.

### Did combining the models help?

The [test rule](../SPEC.md#investor-research--decision-before-replay) was committed before this replay. For each horizon and team, Persistence trusts Rotation alone after two consecutive gaps with the same sign. Otherwise it splits equally. This is a proxy for a durable change. A different schedule can cause a repeat gap without a roster change. We knew the historical results when proposing the experiment.

| 2025–26 index RMSE, lower is better | 7 days | 28 days |
| --- | ---: | ---: |
| Paired | 186.64 | 488.32 |
| Rotation | **181.04** | 468.73 |
| Half each | 182.73 | 475.10 |
| Persistence | 181.11 | **464.33** |
| Depth | 181.35 | 474.44 |

Persistence won the four-week table but missed the 1% improvement requirement against Rotation. It lost the weekly comparison and both earlier-season comparisons. On just the six largest four-week disagreements, Rotation scored 609.53 versus Paired's 550.69. The model with lower average error can struggle on the very rows a scanner draws attention to. Keep both models separate. The [full study](../PERSISTENCE.md) includes the direction, month and team checks for 1,800 windows.

The [game-count study](../RANGES.md) adds a distinct uncertainty estimate for one through 14 games. The original calendar bands remain on Daily. The matched approach had slightly worse weekly interval score and slightly better four-week score, with fewer long windows supported. Rotation's own calibrated intervals scored better than either Paired interval on those common windows. These findings support continued comparison, with no trade probabilities inferred.

### Five findings ranked by reliability

| Rank | Finding | Best support and strongest challenge | Confidence |
| --- | --- | --- | --- |
| 1 | Price imposes a conditional hurdle in points. | Contract terms and algebra support it. An incorrect close or fixing breaks the calculation's relevance. | 10/10 for the arithmetic |
| 2 | Opponent positions can magnify the same result. | Formula and two seasons agree. Other games and unequal sizes alter the contract exposure. | 9/10 for the single game |
| 3 | More accurate minutes alone are insufficient. | Matched rows support the skeptic. A different role model may still help. | 9/10 within this sample |
| 4 | Rotation warrants a separate forward trial. | Lower average error and interval score support the practitioner. Concentration and imperfect historical availability limit generalization. | 7/10 for prioritizing the trial |
| 5 | Lasting player changes leave an exploitable gap. | The basketball mechanism is plausible. There is no matched evidence of slow market reaction or achievable net returns. | 2/10 for an economic edge |

The hidden connection across the sources is the timing of the denominator. Player growth, more information, and extra games all matter only to the extent they arrive in time to change this contract. Waiting can improve the forecast while destroying the opportunity.

**Practical next test.** Keep the [December 21 forward comparison](../FORWARD.md) sealed. For later cohorts preserve every team and forecast vintage. Measure revisions against Paired errors using all teams and the largest absolute disagreement separately, split positive and negative changes, and omit each team and period in turn. Preserve ranking misses and failures to observe prices. Require fresh same-day player inputs before evaluating daily player changes.

**Financial test once permitted.** Pre-register instruments, observation windows, quote age, minimum displayed size, a second quote check, costs, abstentions, limits on common exposures and a fixed evaluation period. Capture official opening and final values, distinguish completed but unpublished games from future ones, and compare forecast errors with contemporaneous midpoints. Separately compare the quote-side scenarios after costs with standing aside. Include missing observations in coverage, keep all teams together by fixing, and reserve later dates for external replication. Reject the economic thesis if the apparent gap vanishes on refresh, after costs or on excluding one cluster. Inadequate coverage leaves the question unanswered. The [paper journal](../PAPER.md) continues to log missing quotes.

## 4 · Self-review

**B for the research decision, incomplete for profitability.** The weakest step is inferring underreaction from disagreement between two basketball models. Familiar seasons, corrected statistics, overlapping outcomes and related investment content can all inflate confidence. Long-horizon equity investors are overrepresented. The missing sixth view is a benchmark administrator who can reconcile publication and correction timestamps. Applying that view here means keeping official comparisons empty and exposing starting-level sensitivity. A stronger study needs licensed contemporaneous data, verified fixture and player vintages, independent reproduction on a fresh season and observations of what was actually available after the decision delay. Neither heavier model tuning nor an additional investor endorsement can supply that evidence.
