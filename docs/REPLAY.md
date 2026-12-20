# One-contract paper replay

**Real coverage on December 20, 2026 was zero matched contracts.** No permitted quote and settlement history was available here. The initial NBA listings had yet to expire. The tests use invented prices, dates and identifiers with a simulated clock. They demonstrate the calculation only. See the [market evidence and access limits](MARKETS.md).

## Calculation

The browser and replay share [price](../web/pricing.mjs). One hypothetical contract crosses the book once and stays open to final cash settlement. Let `m` be dollars per index point, `V` the forecast final **level** and `C = fee + m × slip` the total cost in dollars beyond the displayed spread. [CME SER 9835, Exhibits 1–3](https://www.cmegroup.com/notices/ser/2026/11/ser-9835.pdf#page=2) specifies $0.10 per point for Micro and $10 for standard, whole-point outright quotes and final settlement to 0.01 point.

| Paper side | Estimated net USD | Strict condition for a positive estimate |
| --- | ---: | --- |
| Long | `m × (V − ask) − C` | `ask < V − C/m` |
| Short | `m × (bid − V) − C` | `bid > V + C/m` |

If neither side clears costs, record a flat decision worth $0. Equalities break even. Integer arithmetic uses forecasts rounded to six decimals and costs with at most six decimals. Thresholds are continuous. The highest qualifying whole ask is `ceil(buyBelow) − 1` and the lowest qualifying whole bid is `floor(sellAbove) + 1`.

**Synthetic example.** A Micro forecast of 7,515, a 7,498 bid and 7,500 ask, $0.30 total fee and 2 points of extra slippage imply $0.50 total cost. The long estimate is +$1.00. A 7,490.25 final would instead yield −$1.475 before broker rounding. Doubling the fee alone gives −$1.775. One additional tick of slippage alone gives −$1.575. Each scenario holds the original side fixed.

The [basketball study](SPEC.md) estimates changes from games. To form `V`, use a timestamped, permitted starting level and reconcile all remaining contributions, publication delays, corrections and awards through the exact contract fixing. A change over seven or 28 days cannot be used directly as a settlement level.

## Private inputs

[The local CLI](../scripts/replay.mjs) reads four ignored JSON arrays under `private/` beside the script. Keep these files and console output off the public site. Never include access keys. Each array must contain one row per identical contract, including flat decisions. Extra fields, unmatched rows and duplicate products with the same expiry stop the entire run.

Every row needs the following fields.

| Field | Meaning |
| --- | --- |
| `team`, `product`, `size` | CME team abbreviation, product root and either `micro` or `standard`. Boston examples are `BOS` with `BOSBM`, `BOS1B` through `BOS5B`, or `BOSB` for standard. |
| `securityId` | Exact CME security ID as a positive decimal string in signed 32-bit range. |
| `expiry` or `lastTradeAt` | Scheduled termination in UTC. The instrument definition uses `lastTradeAt`. Each other file uses `expiry` and must match the same instant. |
| `source` | Nonblank reference to the retained definition, forecast version, book snapshot or official release. |

Use UTC strings such as `2026-12-20T15:04:59.900Z` or `2026-12-20T15:05:00Z`. Prices, fees, slippage and depths must be JSON numbers. Each file also needs these specific fields.

| File | Additional fields |
| --- | --- |
| `instruments.json` | Independent dated definition for an active outright. Include `contractMonth` as a six-digit YYYYMM string, `updatedAt` for the exchange revision, `receivedAt` for the local snapshot and `activationAt` for the start of trading. |
| `forecasts.json` | `cutoffAt` for the latest information used, `createdAt` for the frozen forecast and `decisionAt` for its preselected decision time. Include `fair` (V), positive `fee` in USD for all entry, broker, clearing, settlement and carrying costs, and nonnegative `slip` in points. |
| `quotes.json` | Exchange time `quotedAt`, local receipt time `receivedAt`, `executable` set to true, signed integer `bid` below `ask`, and positive whole contract counts `bidSize` and `askSize`. Check open status, halts and feed continuity before marking a quote executable. |
| `settlements.json` | `kind` set to `"final"`, official final `level` and actual `publishedAt`. Exclude daily marks and provisional levels. Keep delayed releases separate from scheduled expiry. |

Use an authorized definition archived independently of the other three files. [CME’s MDP 3.0 futures definition](https://cmegroupclientsite.atlassian.net/wiki/spaces/EPICSANDBOX/pages/457327569/MDP%2B3.0%2B-%2BMarket%2BData%2BSecurity%2BDefinition%2B-%2BFutures) identifies product, security, contract month and last update in tags 6937, 48, 200 and 779. Use event times from tag 1145 for event types 5 (activation) and 7 (last eligible trade). Retain the precise original timestamps and reconcile modifications and deletions before preparing a snapshot. The [synthetic test fixture](../tests/node/test_pricing.mjs) shows the normalized fields. Preserve every preselected opportunity and its raw source independently so omitted, rejected and pending cases can be counted.

## Timing and verification

The replay requires the following order.

```text
cutoffAt ≤ createdAt < quotedAt ≤ receivedAt ≤ decisionAt < expiry ≤ publishedAt ≤ replay clock
instrument.updatedAt ≤ instrument.receivedAt ≤ createdAt
activationAt ≤ quotedAt ≤ decisionAt < lastTradeAt
```

Research limits at decision time are 24 hours each for the input cutoff and instrument snapshot, one hour for the forecast and five seconds for the exchange quote. The definition’s revision can be older if the current snapshot confirms it. The sample starts at 00:00 UTC on December 15, 2026.

The replay checks team, root, size, security ID and expiry against the definition. It rejects overlapping ID assignments and duplicate weekly fixings for one team even under different digits. It screens regular Globex maintenance and requires 9 a.m. Chicago termination. Serial expiries must fall on a weekday in the first seven days after the contract month. Weekly expiries must fall on a Tuesday during the listed October–May contract month or the first week afterward. Only the dated definition supplies the weekly digit. These checks cannot authenticate records or confirm holiday schedules, exact listings, first trading days or the next trade date before ID reuse. Verify those against source records.

For a given team and contract month, standard and Micro monthlies must terminate at the same instant. All contracts on that team scheduled for the same fixing must report the same final index level, including a weekly that coincides with a monthly. The replay rejects conflicting records even when each contract passes its own checks. See [CME Chapter 25, rules 2502.G and 2503.A](https://www.cmegroup.com/rulebook/CME/I/25.pdf) and [Chapter 26, rules 2602.G and 2603.A](https://www.cmegroup.com/rulebook/CME/I/26.pdf).

Verified with Node 24.16.0 using `node --test tests/node/test_pricing.mjs`. Running `node scripts/replay.mjs` prints local JSON with contract and entry counts plus each decision, expected net, final net and two independent cost stresses in USD. Missing files or invalid records produce a nonzero exit without partial results. The CLI has no order connection.

One snapshot assumes an immediate fill for one contract at the displayed side plus slippage. The replay omits changing depth, execution delay, daily variation margin, forced liquidation and broker rounding. It cannot establish fill rates, account returns or a persistent advantage.
