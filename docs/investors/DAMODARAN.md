# Aswath Damodaran · What would have to happen for this price to work?

**December 20, 2026 · Courtline research on main at 2510a93.** Start with the game, write down how it could change the box score, then ask which assumptions would cover the price. A team can win while its index falls. In the [archived games](../../data/basketball.json.gz) this happened 43 times in 6,150 regular-season matchups. Even revealing the winner leaves substantial uncertainty. Keep the scanner in index points. A win probability inferred from a quote would depend on assumptions about the rest of the box score.

This follows the [four-stage guide](https://docs.google.com/document/d/1FW_lU06dN5511W6rb7pGloayd_VbbzzeMtRgZ1hNLzo/edit) and extends the [Eisman review](../RESEARCH.md#steve-eisman-and-the-manual-scanner). Eisman's question was what could invalidate a thesis before expiry. Damodaran adds a way to work backward from price and expose how much the thesis requires. The applications, tests and judgments below are ours. Damodaran did not assess these contracts.

## What the lectures and writing support

| Primary evidence | Damodaran's argument | Courtline application and limit |
| --- | --- | --- |
| [Session 6, February 12, 2025, 07:19–09:16](https://www.youtube.com/watch?v=ouNEMzzNQEo&t=439s) · [transcript](https://2outube.com/watch?v=ouNEMzzNQEo) · [NYU slides, p. 39](https://pages.stern.nyu.edu/~adamodar/pdfiles/country/val2daySept24.pdf#page=39) · [The Price of Risk, March 2026](https://aswathdamodaran.blogspot.com/2026/03/the-price-of-risk-equity-risk-premium.html) | Solve for the return consistent with the index price and assumed future distributions to shareholders. His classroom example holds the rise in price fixed and changes earnings growth. The inferred premium can move either way. | Solve for one unknown at a time. Show how the answer changes when other inputs move. The sports contract provides no claim on franchise cash flows. Leave corporate discount rates and terminal growth out. |
| [Session 14, March 17, 2025, 03:17–03:52 onward](https://www.youtube.com/watch?v=WEgelyAqeeA&t=197s) · [transcript](https://2outube.com/watch?v=WEgelyAqeeA) · [Narrative and Numbers, January 2017](https://aswathdamodaran.blogspot.com/2017/01/narrative-and-numbers-how-number.html) · [NYU slides, p. 141](https://pages.stern.nyu.edu/~adamodar/pdfiles/country/val2daySept24.pdf#page=141) | He describes the temptation to change assumptions until the estimate agrees with the price. He also asks analysts to seek criticism, test plausibility and translate the story into model inputs. | Freeze the basketball estimate before reviewing prices. A ball handler's absence needs a named replacement, transferred minutes and changes to expected assists and team turnovers. Log contrary evidence and score a revision separately. |
| [Session 17, April 2, 2025, 06:52](https://www.youtube.com/watch?v=ldTsmcTNJE8&t=412s) and [24:44–26:41](https://www.youtube.com/watch?v=ldTsmcTNJE8&t=1484s) · [transcript](https://2outube.com/watch?v=ldTsmcTNJE8) · [NYU slides, pp. 56–57](https://pages.stern.nyu.edu/~adamodar/pdfiles/country/valueversuspriceNew.pdf#page=56) · [Twitter IPO, October 2013](https://aswathdamodaran.blogspot.com/2013/10/twitter-ipo-why-good-trade-be-bad.html) | Comparable prices need consistent definitions. Dividing the equity price by earnings available to all capital providers can systematically favor indebted firms. An estimate of business value and a forecast of the next trade answer different questions. | Comparing absolute team levels mixes past performance with remaining games. Subtract each team's matching prior close, align the fixing and compare the remaining points. An early exit would need a separate executable exit price. |
| [Tesla, January 2023](https://aswathdamodaran.blogspot.com/2023/01/tesla-in-2023-return-to-reality-start.html) | He explains why the margin of a niche producer would conflict with the scale in his revenue projection, then varies uncertain inputs. | Keep game scenarios internally consistent. Moving a loss to a win requires a different scoring margin. A defense credited with a steal also creates an opponent turnover. Vary those terms together. |

**Access.** The [channel](https://www.youtube.com/channel/UCLvnJL8htRR1T9cbSccaoVw) exposed only a shell. We checked indexed YouTube descriptions and dates, read the linked time-coded machine transcripts in excerpts and checked the [NYU course outline](https://pages.stern.nyu.edu/~adamodar/New_Home_Page/webcasteqspr25.htm). The slides are parallel NYU teaching material. The transcript times are navigation aids. We did not play the videos or verify the audio. The [blog homepage](https://aswathdamodaran.blogspot.com/) failed to load directly. We read the linked individual articles. The channel, blog and slides represent one author's evidence.

## Stage 1 · Five perspectives

These are analytic roles. Each brings a different test.

| Perspective | Position and strongest evidence | Distinct insight |
| --- | --- | --- |
| Practitioner | A holder through expiry has a specific cash fixing. [CME rule 2603.A](https://www.cmegroup.com/rulebook/CME/I/26.pdf#page=2) specifies the official index close and what happens if publication is delayed. | Record the fixing that actually applied. A scheduled game can miss the relevant close. |
| Academic | A linear payoff calls for the conditional mean of the fixing. [Gneiting's study of point forecasts](https://www.bundesbank.de/resource/blob/635562/7d3de0f3fc003e5b4864828143f268cf/mL/2012-06-01-eltville-11-gneiting-paper-data.pdf) shows why squared error rewards forecasting the mean under finite second moments. | Score win probabilities and expected points separately. A better-calibrated win model can still miss the size of the moves. |
| Skeptic | A compelling mechanism can improve an intermediate input and worsen the target. [Depth](../DEPTH.md) reduced misplaced minutes by 9.64% weekly while index RMSE rose from 181.04 to 181.35 against Rotation. | Require an improvement on the final target before promoting the story. |
| Economist | [CME describes hedging uses](https://www.cmegroup.com/articles/faqs/faq-cme-fspi-sports-index-futures-and-methodology.html). A sponsor seeking protection could accept a price a directional trader would decline, and a liquidity provider may require compensation for inventory risk. | Our fees move our break-even threshold even if everyone else's beliefs stay fixed. No participant records identify who took a side or why. |
| Historian | Damodaran [reported selling Tesla for $640 in January 2020](https://aswathdamodaran.blogspot.com/2020/01/an-ode-to-luck-revisiting-my-tesla.html) after raising his valuation and crediting luck for his entry timing. His [February account](https://aswathdamodaran.blogspot.com/2020/02/a-do-it-yourself-diy-valuation-of-tesla.html) and [CNBC's contemporaneous coverage](https://www.youtube.com/watch?v=cVtANMYLi7M) record a subsequent intraday price above $900 on the then-current share basis. | This challenges using a valuation gap to time the next price. Selling a holding differs from opening a short. The price path neither verifies his private fill nor settles the long-run valuation dispute. |

## Stage 2 · Where the arguments clash

- **Can price reveal beliefs?** The practitioner can solve for an input that would break even. The economist objects to calling that input consensus. Even for binary contracts, [Manski](https://www.sciencedirect.com/science/article/pii/S016517650600022X) finds only bounds on mean beliefs under his assumptions. [Wolfers and Zitzewitz](https://users.nber.org/~jwolfers/papers/InterpretingPredictionMarketPrices.pdf) show conditions for equality or close approximation under other assumptions. This contract pays on a variable index level.
- **Should the market change the estimate?** The historian points to costly disagreements with price. The skeptic warns that revising until the gap disappears destroys an independent benchmark. Preserve both the pre-price forecast and any separately timestamped revision.
- **Does a better story improve the forecast?** The practitioner wants a credible account of minutes and box statistics. The academic requires smaller point errors on fresh dates. Depth shows why these tests can disagree.

**Strongest evidence** comes from the practitioner's settlement rule and the academic's loss calculation. **Weakest evidence** concerns which incentives explain a particular quote. No participant or order history establishes that. All five views require a fixed target, dated assumptions and a defined horizon. Their shared blind spot is whether the box-score distribution within wins and losses changes systematically in games where executable liquidity is available.

**Decisive question.** With the same pregame win probabilities and identical contract coverage, do matchup-specific estimates of points in wins and losses improve on fixed league averages and the direct Paired forecast?

## Stage 3 · A test with the winner revealed

**Briefing.** We gave a deliberately unrealistic advantage to a winner-only model by revealing the result of every game. Even the best two constants fitted to the 2025–26 outcomes left 45.28 index points of root mean squared error per team-game. A single win probability can support very different expected moves depending on the margin, assists, rebounds, blocks, steals and turnovers conditional on the result. Use reverse calculations to challenge assumptions. Retain Paired and the sealed [forward comparison](../FORWARD.md) while a new hypothesis awaits fresh evidence.

### What a win leaves unexplained

We used the [frozen archive](../../data/basketball.json.gz) and the regular-season weights in [Courtline's scoring specification](../MECHANICS.md) and [implementation](../../src/forecast.py). This applies the same formula retrospectively to five complete seasons, including games beyond the original study's last full window. The [administrator PDF](https://futuresports.com/docs/fspi-nba-team-index-methodology-guide.pdf) could not be reopened in this review. The [CME FAQ](https://www.cmegroup.com/articles/faqs/faq-cme-fspi-sports-index-futures-and-methodology.html) corroborates the use of multiple statistics. These are reconstructed contributions. The [December 31 filing](https://www.cftc.gov/filings/orgrules/rules12152670557.pdf#page=2) still requires a version check before using later fixings.

| Regular seasons | Games | Mean for winner | Mean for loser | Difference | Winners below zero | Losers above zero |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 2021–22 through 2023–24 | 3,690 | +82.37 | −101.15 | 183.52 | 27 | 4 |
| 2024–25 | 1,230 | +89.88 | −101.60 | 191.48 | 8 | 2 |
| 2025–26 | 1,230 | +93.72 | −104.09 | 197.82 | 8 | 2 |

The result award alone separates wins and losses by 100 points. The rest of the observed gap includes the scoring margin and correlated statistics. This is a comparison of different team performances, so changing a particular team's win chance does not establish a causal change of 183.52 points per unit of probability.

**A direct counterexample.** In three games the winner lost index points and the loser gained them. On [February 12, 2025](https://statsdmz.nba.com/pdfs/20250212/20250212_ATLNYK.pdf), New York beat Atlanta 149–148 in overtime. Use player rebounds and the scorer's total turnovers, including team turnovers. In order, the terms are scoring margin, assists, blocks, rebounds, steals, turnovers and result.

```text
New York    +2 − 15 − 15 − 16 + 48 − 90 + 50 = −36
Atlanta     −2 + 15 + 15 + 16 + 96 − 70 − 50 = +20
Combined    8 × (6 + 12) − 5 × (18 + 14)      = −16
```

For each game, give the known winner one constant and the known loser another. Score both teams equally against their reconstructed points.

| Team-game RMSE, points | Use +50 and −50 | Use 2021–24 means | Fit both means on the very season scored |
| --- | ---: | ---: | ---: |
| 2024–25 | 63.33 | 43.73 | 43.41 |
| 2025–26 | 66.85 | 46.03 | 45.28 |

The last column minimizes squared error for any two constants given the realized winner. It uses hindsight twice. This is a limit for that restricted rule only. More information about the matchup could reduce error. Each season has 2,460 dependent team rows. These numbers cannot be compared directly with seven-day or 28-day forecast errors.

### Work backward from a synthetic price

Assume exactly one ordinary regular-season game reaches the fixing, no awards or corrections, and a known prior level `C`. Let `W` and `L` be the expected **whole game** contributions conditional on winning or losing, including the result. Let `p` be the team's pregame win probability. Use ask `A`, bid `B`, extra slippage in points `S`, total dollar fees `D` and dollars per point `M`. Hold through settlement and assume these costs and sides are attainable.

```text
Expected fixing         C + L + p × (W − L)
Cost in points          K = S + D / M
Long break-even p       (A + K − C − L) / (W − L)
Short break-even p      (B − K − C − L) / (W − L)
```

For `W > L`, the estimated long net is positive above its threshold and the short below its threshold. Equality breaks even. With equal means the probability drops out. If the ordering reverses, so do the inequalities. Keep out-of-range thresholds visible as a failed crossing within the scenario. Never clamp them into a probability. Multiple games, unresolved awards, an unknown starting level or a disputed fixing invalidate this simple inversion.

Reuse the [synthetic Micro test](../../tests/node/test_pricing.mjs) with a hypothetical prior level of 7,500, ask 7,500, bid 7,498, $0.30 fees, two points of extra slippage and [$0.10 per point](https://www.cmegroup.com/rulebook/CME/I/26.pdf). Costs consume five points beyond the quoted side. The buyer needs a mean move of +5 to break even and the seller needs −7.

| Assumed moves, held fixed | Long threshold | Short threshold |
| --- | ---: | ---: |
| 2021–24 means | 57.84% | 51.30% |
| 2024–25 means | 55.67% | 49.40% |
| 2025–26 means | 55.15% | 49.08% |

**Hidden connection.** With the price and costs unchanged, a 50% win scenario clears the short threshold under the first assumptions and clears neither side under the last two. A shift in conditional box scores alone can change the decision. The rows are a sensitivity check using full-season averages. None identifies a market probability or a historical opportunity.

### Five findings ranked by reliability

| Rank | Finding | Support | Challenge |
| --- | --- | --- | --- |
| 1 | The cash fixing and cost-adjusted entry determine the settlement result. | Practitioner, economist | Historian points out that an earlier exit changes the question. |
| 2 | Knowing the winner leaves material game-level error in this archive. | Academic, skeptic | Practitioner could condition on more than the winner. |
| 3 | Even an exact break-even calculation cannot uniquely recover market beliefs here. | Economist, academic | Practitioner can infer a threshold after specifying both conditional means. |
| 4 | The choice of historical averages can flip a synthetic decision. | Historian, skeptic | Economist has no evidence these league means characterize a quoted matchup. |
| 5 | Estimating both conditional means by matchup might improve the forecast. | Practitioner, historian | Academic and skeptic require a fresh comparison against Paired. |

**Action and rejection test.** For a future study, freeze one pre-tip win forecast per game and the same information cutoff for both alternatives. Compare a fixed pair of prior league means with conditional means estimated using only earlier matchups. Score the resulting point forecasts against Paired on the same games. Score the win forecast separately by mean squared error against the win indicator. Report error within each result, pooled RMSE and changes when omitting each whole date. Reject promotion if the challenger fails to beat either comparator or an omitted date reverses the improvement. Keep missing and postponed games visible. This proposed screen has no trading interpretation.

**Frontier question.** Does any gain survive on the subset with verified official levels, matched expiry, permissioned quotes and size after decision delay, all costs and final settlements? Compare selection with abstention on fresh dates and record missing books. [Access limits](../DATA_ACCESS.md) leave that question open.

## Stage 4 · Self-review

| Rank | Confidence | Reason |
| --- | ---: | --- |
| 1 | 10/10 | Contract rule and arithmetic under the stated execution assumptions. |
| 2 | 9/10 | Reproducible archive counts and an official box-score check. Rebuilt levels lack official reconciliation. |
| 3 | 9/10 | One equation leaves multiple inputs free. Stronger structural assumptions could identify more. |
| 4 | 8/10 | The arithmetic is exact before rounding. Applicability is confined to a synthetic quote and chosen scenarios. |
| 5 | 4/10 | The weakest claim needs dated pregame estimates, adequate samples within each result and unseen outcomes. |

**Bias and grade.** B+ for a diagnostic. The skeptic gets extra weight from a deliberately extreme historical example. Reporting all 6,150 matchups limits that selection bias. This is a self-assessment, with no independent academic review. A sixth perspective, an exchange liquidity provider, could explain when displayed size disappears and whether missing quotes select unusually uncertain games. Add delayed book observations and a prospective test before making an economic claim.

<details>
<summary>Reproduce the historical tables with standard Python from the repository root</summary>

The printed year is the starting year of the last season in each group. The final pair of numbers is the long and short break-even fraction for the synthetic example.

```python
import gzip, hashlib, json
from math import sqrt
from pathlib import Path
from statistics import mean

raw = gzip.decompress(Path("data/basketball.json.gz").read_bytes())
assert hashlib.sha256(raw).hexdigest() == json.loads(Path("data/sources.json").read_text())["games_sha256"]

def delta(t, o):
    return (2*(t["pts"] - o["pts"]) + t["ast"] - o["ast"]
            + 3*(t["blk"] - o["blk"]) + 2*(t["reb"] - o["reb"])
            + 8*t["stl"] - 5*t["tov"] + (50 if t["pts"] > o["pts"] else -50))

groups = {2023: [], 2024: [], 2025: []}
for g in json.loads(raw):
    if not 2021 <= g["season"] <= 2025:
        continue
    loser, winner = sorted([g["h"], g["a"]], key=lambda x: x["pts"])
    assert winner["pts"] > loser["pts"]
    w, l = delta(winner, loser), delta(loser, winner)
    assert w+l == 8*(winner["stl"] + loser["stl"]) - 5*(winner["tov"] + loser["tov"])
    groups[max(g["season"], 2023)].append((w, l))
    if w < 0 < l:
        print(g["date"], g["home"], g["away"], w, l)

prior = tuple(map(mean, zip(*groups[2023])))
def error(rows, pair):
    return sqrt(mean((x-y)**2 for row in rows for x, y in zip(row, pair)))

for year, rows in groups.items():
    W, L = map(mean, zip(*rows))
    print(year, len(rows), W, L, W-L, sum(w < 0 for w,l in rows), sum(l > 0 for w,l in rows))
    print("Known winner RMSE", error(rows, (50, -50)), error(rows, prior), error(rows, (W,L)))
    print("Break-even", [(x-L)/(W-L) for x in (5,-7)])
```

</details>
