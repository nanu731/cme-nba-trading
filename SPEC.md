# NBA futures research desk

A single operator should be able to compare all 30 teams, inspect the drivers and uncertainty of basketball projections at short and longer horizons, and see what bid or offer would cover all costs in a hypothetical contract. Everything must run on free local compute and a static Cloudflare Pages site. No trading credentials, capital, orders, paid data or return promises.

## Decision record

Development started on main at ded3d1c. The repository had only its title, ignore rules and license. The initial preference for ECC reflected parallelism, specialist risk checks and explicit milestones. A long checklist could still miss a biased test. The three independent council advisers all preferred Matt Pocock's shorter implementation and review loop.

- The skeptic wanted evidence that one contract could be replayed with permitted prices before expanding.
- The pragmatist favored a working end-to-end slice to expose data gaps.
- The critic wanted a separate reviewer for research assumptions and an untouched time period.

Use Matt Pocock's vertical tests and parallel standards and specification reviews plus an independent quantitative review. Preserve the skeptic's objection by reporting missing contracts, not imputing a price history. One simulated contract checks mechanics only. Publish the basketball study even if no contract has matured.

## Acceptance checks

1. Document sources, calculation, market economics, dates, trading constraints and missing permissions. Reconcile a worked game, including asymmetric terms, and fail on incomplete boxes.
2. Freeze a chronological experiment before seeing test scores. Measure the change in regular-season game contributions for 7 and 28 calendar days from a common start, conditional on the schedule. Exclude season boundaries. Compare zero change, simple team form and opponent-adjusted models. Train on 2021–24, select by validation root mean squared error on 2024–25 separately per horizon and report 2025–26 once. Refit using only earlier results at each origin. Publish both successes and failures, sample sizes, baseline comparisons and uncertainty. Reserve 2026–27 for forward evidence.
3. Measure each team's fluctuations, scoring drivers and forecast error. Never label game-only estimates as licensed closing levels, traded prices or returns. No real-world edge claim without timestamped executable prices, fees, depth, settlement and out-of-sample results.
4. Check a single-contract paper decision through settlement with synthetic tests, include costs and adverse scenarios, and reject missing or stale inputs. Keep private inputs local. Report real replay coverage separately.
5. Give the browser operator a direct path from team comparison to projections, uncertainty, cost scenarios and verification. Test narrow, wide, keyboard, missing inputs and calculation consistency. Deploy only reviewed static assets, push the scoped commits to the requested repository and verify both destinations.

The live release remains a separate decision. It would require explicit authorization, rights, reconciled forward paper performance, margin and loss limits, exposure controls, duplicate prevention, reconciliation and a tested stop mechanism.

### Frozen estimator choices

Use non-overlapping blocks within each horizon starting on opening day. Drop the partial last block. Include all teams, with a separate check for inactivity. Use trailing 20 game contributions, no change, and two weighted linear models. Both regressions use an intercept, signed home venue, a signed advantage when only the opponent played yesterday, 150 calendar days of half-life and ridge penalty 12 except the intercept. Adjusted estimates separate offensive-side and opponent effects on total contributions. Paired uses one coefficient per team, subtracting the opponent's. These are fixed research choices. Use empirical validation residual deciles scaled by the square root of game count, evaluate coverage on the held-out year, and label them approximate. Rank by validation RMSE only. Preserve negative or weak results. Condition on realized schedules and corrected historical statistics. Overlapping inputs, repeated teams and shared games make the rows dependent. Report coverage for all and active teams separately.

## Rotation challenger · December 20, 2026

Decision recorded before calculating Rotation validation or test scores. The 2025–26 outcomes and team model results were already inspected. This is a new retrospective comparison. Preserve the original study and sealed forecasts. No return or trade selection claim can be tested without matched permitted prices, costs and settlements.

**Council.** Build a standalone forecast from players. The pragmatist favored shrunk per-minute box rates, projected rotations and matchup terms. The skeptic wanted a comparison with the best team-only mix because an individually weaker model can still contribute. The critic favored coarse weights and testing the influence of each full date. The strongest objection is that minutes and reports reconstructed from final records can look better than inputs available when trading.

- Reuse the exact non-overlapping 7- and 28-day windows, all 30 teams and regular-game point target in the frozen study. Historical schedules and corrected box scores are retrospective. Use prior game dates only, including for roster, starters, minute shares, stat rates and player impact. Treat reports with printed times through 10 a.m. Eastern on the origin date as historical evidence for the specified game. Unknown reports imply no new information. Never substitute later starters or roll future updates into an issued window.
- Estimate player effects from prior minute exposures. Project 240 minutes per team using recent history, prior starts and current availability evidence. Compare the rotations using player production, on-court margins, venue, rest and matchup interactions. Fit on chronological pregame feature rows beginning after the 2021–22 warm-up. Add completed blocks only. Exclude Paired, Adjusted, team coefficients and team-model residuals as features. Separate fits remove reports or interaction terms to measure incremental information. Include idle teams. Record coverage and any fallback.
- Choose nonnegative weights in quarter steps summing to one by 2024–25 validation RMSE per horizon. Compare Paired and Adjusted alone or together against the grid adding Rotation. Break ties by fewer active models then larger Paired and Adjusted weights. Show standalone Rotation, equal Paired/Rotation, ablations and earlier baselines. Do not tune on 2025–26 or promote the best-looking test row after the fact.
- Measure matched RMSE, absolute error, bias, active-team error, error dependence, leave-one-date-out gains and resampling with all teams together. The unit is the date, with only six four-week blocks. A candidate with any Rotation weight must reduce test RMSE against both Paired and the best team blend by at least 1% and retain both improvements in every single-block omission to qualify for forward consideration per horizon. This 1% research screen is an engineering choice, with no economic interpretation. Require new preregistered forward evidence before changing the production model.
