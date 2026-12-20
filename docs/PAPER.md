# Daily paper journal

**No live quote entitlement is configured.** The normal result is one gap per team, each with a null quote and the reason `no_entitlement`. A missing quote says nothing about whether anyone traded. There are no orders, fill records or returns. See the [access review](DATA_ACCESS.md).

## Active Cloudflare journal

[The cloud job](../worker/cloud_job.mjs) implements the current no-entitlement policy in [private storage](DAILY.md). Its first write to `paper/YYYY-MM-DD` preserves the whole 30-team batch on a failed collection or a successful issue. A retry cannot replace it. The original December 20 batch was migrated intact. Only coverage counts go to the dashboard. No executable book, live connection or simulated fills are configured. A future authorized strategy would require separate validation before enabling the private replay engine in the cloud.

## Offline journal and authorized replay protocol

[paper.mjs](../scripts/paper.mjs) takes an existing private directory and a frozen daily forecast file as its two arguments under Node 24. The directory belongs outside this checkout or under its ignored `private/` folder. Keep it separate from the historical replay inputs. The program has no network client. It writes only the local journal and a temporary lock.

Each Eastern start date has one batch in `paper.jsonl`. The first check freezes all decisions and gaps together. A retry can add newly verified final scores, never a replacement decision or a backfilled price. A day with only a `start` date can still log gaps. A preexisting lock or truncated journal stops the writer for investigation. Keep both the journal and the independent source evidence private.

The JSON summary reports the following counts.

- `teams` counts the 30 teams. Without a listing, each team contributes one skip. With dated definitions, each contract gets its own row, so `skipped` plus `decisions` can exceed 30. The `reasons` object counts each type of skip.
- `long`, `short` and `flat` partition that day's decisions. The first eligible observation of a contract freezes its side, including flat. Later checks of that instrument record `already_decided`.
- `pending` and `scored` cover all dates, including flat decisions. `netUSD` stays null until at least one directional decision has an official final. It then sums the [one-contract scenarios](REPLAY.md) for settled decisions. These calculations assume the quoted side and supplied slippage. There is no fill evidence, account balance or return calculation.

## Inputs for a future authorized source

Without a valid grant the program does not read external market files. `authorized.json` is a private record of an existing grant. Creating this file cannot confer rights. It must have a nonblank evidence reference in `source`, UTC timestamps `validFrom` and `validUntil`, and `researchAndReplay` set to true only after confirming no-cost automated use, private retention and scoring for all inputs. Keep credentials out of every file.

The remaining inputs are local JSON arrays. They must come from independently verified sources. Invalid or missing evidence blocks a decision. No program here authenticates the source or the grant.

| File | Evidence |
| --- | --- |
| `instruments.json` | Current dated exchange definitions in the [replay format](REPLAY.md#private-inputs). A contradictory list blocks the batch. |
| `quotes.json` | One matching executable two-sided snapshot per contract in replay format. The exchange quote must follow forecast issuance and be at most five seconds old at decision time. The receipt must precede or equal the decision. |
| `basis.json` | One independently reconciled starting level, fixing schedule and cost record per contract, as detailed below. |
| `settlements.json` | Official finals in replay format, read only after the decision batch is durable. Missing, duplicate, early or mismatched finals leave previously recorded decisions pending. |

The journal checks both monthly sizes against any termination already frozen for the same team and month. Before freezing a daily batch, it compares otherwise eligible contracts on the same team with the same fixing. If their starting levels or forecast final levels disagree, it skips that group with reason `conflicting_basis`. Quotes, fees and slippage can differ by contract.

For a [shared fixing](REPLAY.md#timing-and-verification), the journal compares eligible final levels before writing any new scores. Conflicting levels leave the affected new scores pending. A missing or unpublished final leaves only that contract pending. A later release must agree with any score already recorded for that fixing, even if the earlier release has left the input file. Earlier decisions and scores stay intact.

Each basis row includes the replay identity fields `team`, `product`, `size`, `securityId`, `expiry` and `source`. The remaining fields have these meanings.

- `verified` must be true. The permitted starting `level` covers games through `through`, the day before the forecast. UTC `cutoffAt` is when the last relevant input became available. All basis inputs must be known by forecast issuance.
- `gameDates` lists the exact Eastern game dates expected to enter the fixing, in order. These must match the daily forecast's 28-day fixture list from the start through the day before 9 a.m. Chicago expiration. The journal rejects maturities beyond the window or past the declared regular season. If the date rule cannot describe the official publication schedule, leave the basis unverified.
- `otherChange` explicitly accounts for any additional projected points such as corrections and awards. The forecast level adds this value and only the matching fixture changes to the starting level. Reconcile any pending releases and avoid counting a game twice.
- `entryUSD`, `brokerUSD`, `settlementUSD` and `otherUSD` cover exchange entry, brokerage, expiration and remaining charges per contract. Include clearing, regulatory and carrying costs exactly once. Each amount is nonnegative with at most six decimals and the sum must be positive. `slip` separately records extra slippage in points. No fee or slippage defaults apply.

The [tests](../tests/node/test_paper.mjs) use synthetic inputs and a controlled clock. They check missing data, stale and ambiguous evidence, schedule coverage, cost validation, duplicate prevention and deferred scoring. They provide no evidence of executable NBA prices.
