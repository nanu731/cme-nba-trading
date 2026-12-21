# Daily paper journal

**No live quote entitlement is configured.** The normal result is one gap per team, each with a null quote and the reason `no_entitlement`. A missing quote says nothing about whether anyone traded. There are no orders, fill records or returns. See the [access review](DATA_ACCESS.md).

## Active Cloudflare journal

[The cloud job](../worker/cloud_job.mjs) implements the current no-entitlement policy in [private storage](DAILY.md). Its first write to `paper/YYYY-MM-DD` preserves the whole 30-team batch on a failed collection or a successful issue. A retry cannot replace it. The original December 20 batch was migrated intact. Only coverage counts go to the dashboard. No executable book, live connection or simulated fills are configured. A future authorized strategy would require separate validation before enabling the private replay engine in the cloud.

## Offline journal and authorized replay protocol

[paper.mjs](../scripts/paper.mjs) takes an existing private directory and a frozen daily forecast file as its two arguments under Node 24. The directory belongs outside this checkout or under its ignored `private/` folder. Keep it separate from the historical replay inputs. The program has no network client. It writes only the local journal and a temporary lock.

Each Eastern start date has one batch in `paper.jsonl`. The first check freezes all decisions and gaps together. A retry can add newly verified final scores, never a replacement decision or a backfilled price. A day with only a `start` date can still log gaps. A preexisting lock, linked journal file or truncated journal stops the writer for investigation. Keep both the journal and the independent source evidence private.

The JSON summary reports the following counts.

- `teams` counts the 30 teams. Without a listing, each team contributes one skip. With dated definitions, each contract gets its own row, so `skipped` plus `decisions` can exceed 30. The `reasons` object counts each type of skip.
- `long`, `short` and `flat` partition that day's decisions. The first eligible observation of a contract freezes its side, including flat. Later checks of that instrument record `already_decided`.
- `pending` and `scored` cover all dates, including flat decisions. `netUSD` stays null until at least one directional decision has an official final. It then sums the [one-contract scenarios](REPLAY.md) for settled decisions. These calculations assume the quoted side and supplied slippage. There is no fill evidence, account balance or return calculation.

## Inputs for a future authorized source

Without a valid grant the program does not read external market files. The grant must cover the input cutoff, definition receipt and decision. A grant at scoring must cover the actual publication time as well. A replacement grant that excludes the decision time cannot supply a delayed quote. `authorized.json` is a private record of an existing grant. Creating this file cannot confer rights. It must have a nonblank evidence reference in `source`, UTC timestamps `validFrom` and `validUntil`, and `researchAndReplay` set to true only after confirming no-cost automated use, private retention and scoring for all inputs. Keep credentials out of every file.

A separate `protocol.json` object records a precommitted research scenario. No values are supplied in this checkout. Once any decision is frozen, the entire plan must stay unchanged for that journal. Use a separate private journal for another study. The plan must contain these fields.

- `source` references the dated plan. UTC `frozenAt` must strictly precede every input cutoff.
- `minimumEdgeUSD` is the nonnegative threshold after all costs. A tie stays flat. The fixed rule takes the first daily check, evaluates one whole contract per listing and holds the scenario to final. Partial size is ineligible.
- `delayMs` is a positive whole number of milliseconds after decision time for the later snapshot.
- `capitalUSD` and `lossLimitUSD` are positive research limits with the loss limit at most the capital limit. Use up to six decimals for all USD inputs. The journal sums adverse losses and margins across pending directional decisions plus the entire proposed directional batch. If losses exceed the loss limit or losses plus margin exceed capital, all new directional rows become `risk_limit` gaps. There is no credit for offsets between teams or products. The loss limit controls supplied exposure scenarios only. Actual losses could be larger.

The remaining inputs are local JSON arrays. They must come from independently verified sources. Invalid or missing evidence blocks a decision. No program here authenticates the source or the grant.

| File | Evidence |
| --- | --- |
| `instruments.json` | Current dated exchange definitions in the [replay format](REPLAY.md#private-inputs). A contradictory list blocks the batch. |
| `quotes.json` | One matching executable two-sided snapshot per contract in replay format. The exchange quote must follow forecast issuance and be at most five seconds old at decision time. The receipt must precede or equal the decision. |
| `basis.json` | One independently reconciled starting level, fixing schedule and cost record per contract, as detailed below. |
| `laterQuotes.json` | Optional delayed snapshot in the same quote format. It affects only the stress check at scoring. |
| `settlements.json` | Official finals in replay format, read only after the decision batch is durable. Missing, duplicate, early or mismatched finals leave previously recorded decisions pending. |

The journal requires the same methodology on previously decided contracts for that team and fixing, even across issue dates. It checks both monthly sizes against any termination already frozen for the same team and month. Before freezing a daily batch, it compares otherwise eligible contracts on the same team with the same fixing. Different starting levels across any maturities for one team block that team. A conflicting fair level or methodology at one fixing blocks that group with reason `conflicting_basis`. Quotes, fees and slippage can differ by contract.

For a [shared fixing](REPLAY.md#timing-and-verification), the journal compares eligible final levels before writing any new scores. Conflicting levels leave the affected new scores pending. A missing or unpublished final leaves only that contract pending. A later release must agree with any score already recorded for that fixing, even if the earlier release has left the input file. Earlier decisions and scores stay intact.

Each basis row includes the replay identity fields `team`, `product`, `size`, `securityId`, `expiry` and `source`. The remaining fields have these meanings.

- `officialSource`, `scheduleSource`, `newsSource`, `calendarSource`, `costSource` and `marginSource` must each point to retained evidence as of the cutoff. Include the official starting publication, schedule and news versions, exact listing and trading calendar, effective charges and applicable broker margin terms. Verify permission, open status and source continuity independently.
- `methodology` identifies the rule version independently reconciled for the fixing. Its inclusive dates `methodologyFrom` and `methodologyThrough` must cover that fixing. For fixings from December 31, 2026 onward the version must start on or after December 31. Leave the row unverified until any changes between the start and fixing are reconciled. The date check cannot verify the actual rule content.
- `marginUSD` and `stressLossUSD` are positive per-contract amounts for required margin and a separately documented adverse move including costs. Neither is inferred from historical basketball errors.
- `verified` must be true. The permitted starting `level` has at most two decimals and covers games through `through`, the day before the forecast. UTC `cutoffAt` is when the last relevant input became available. All basis inputs must be known by forecast issuance.
- `lastRegularGame` must match the daily issue. `gameOpponents` lists team codes in the same order as `gameDates`. `gameChange` must equal the sum of the included forecast changes in fixture order, without intermediate rounding. The full issue must pass the same reciprocal opponent, venue, count and estimate checks as the calendar. Dates use YYYY-MM-DD.
- `gameDates` lists the exact Eastern game dates expected to enter the fixing, in order. These must match the daily forecast's 28-day fixture list from the start through the day before 9 a.m. Chicago expiration. The journal rejects maturities beyond the window or past the declared regular season. If the date rule cannot describe the official publication schedule, leave the basis unverified.
- `otherChange` explicitly accounts for any additional projected points such as corrections and awards. The forecast level adds this value and only the matching fixture changes to the starting level. Reconcile any pending releases and avoid counting a game twice.
- `entryUSD`, `brokerUSD`, `settlementUSD` and `otherUSD` cover exchange entry, brokerage, expiration and remaining charges per contract. Include clearing, regulatory and carrying costs exactly once. Each amount is nonnegative with at most six decimals and the sum must be positive. `slip` separately records extra slippage in points. No fee or slippage defaults apply.

The summary marks all outputs `researchOnly`. The [scenario analysis](REPLAY.md#scenario-analysis) stays null while any decision is pending and when no decisions exist. Gaps remain separate from flats. Legacy decisions lacking a frozen plan cannot be rescored under an invented plan.

The [tests](../tests/node/test_paper.mjs) use synthetic inputs and a controlled clock. They check missing data, stale and ambiguous evidence, schedule coverage, cost validation, duplicate prevention and deferred scoring. They provide no evidence of executable NBA prices.

## Offline execution interface

The isolated [adapter tests](../tests/node/test_execution.mjs) exercise `paperExecution(privateDir, request, simulator)`. Only use trusted local fixtures with `mode: 'synthetic'`. There is no broker, network client, trading credential or daily-job integration. The mode flag is a contract for callers, not a security sandbox.

Use one persistent private directory per scenario. An instruction contains a product root, UTC expiry, security ID string, long or short side, positive whole quantity and integer point limit. The simulator implements `submit(order)` and `lookup(key)`. It returns null for uncertainty or a terminal receipt with the same key, status and filled quantity. Cancelled orders may have partial fills. The simulator is responsible for price and risk logic. Receipts never count toward Courtline performance.

The append-only synthetic journal reserves one instruction per product and exact expiry before submission. A changed payload fails. After interruption, retry the original request against the same simulator state. It can only look up an unresolved instruction, never resubmit. Unknown outcomes block new instructions. A crash before submission may therefore require manual investigation. A stale lock or damaged journal also blocks execution. Preserve the files, verify no process is active and reconcile simulator records before recovering the scenario. This is a single-host safeguard, with no distributed or live delivery guarantees.
