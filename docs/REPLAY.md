# One-contract paper replay

**Real coverage on December 20, 2026 was zero matched contracts.** No permitted quote and settlement history was available here. The initial NBA listings had yet to expire. The tests use invented prices, dates and identifiers with a simulated clock. They demonstrate the calculation only. See the [market evidence and access limits](MARKETS.md).

## Calculation

The browser and replay share [price](../web/pricing.mjs). One hypothetical contract crosses the book once and stays open to final cash settlement. Let `m` be dollars per index point, `V` the forecast final **level** and `C = fee + m × slip` the total cost in dollars beyond the displayed spread. [CME SER 9835, Exhibits 1–3](https://www.cmegroup.com/notices/ser/2026/11/ser-9835.pdf#page=2) specifies $0.10 per point for Micro and $10 for standard, whole-point outright quotes and final settlement to 0.01 point.

| Paper side | Estimated net USD | Strict condition before the plan threshold |
| --- | ---: | --- |
| Long | `m × (V − ask) − C` | `ask < V − C/m` |
| Short | `m × (bid − V) − C` | `bid > V + C/m` |

If neither side clears costs plus the frozen minimum edge, record a flat decision worth $0. Equalities break even. Integer arithmetic uses forecasts rounded to six decimals and costs with at most six decimals. Thresholds are continuous. The highest qualifying whole ask is `ceil(buyBelow) − 1` and the lowest qualifying whole bid is `floor(sellAbove) + 1`.

**Synthetic example.** A Micro forecast of 7,515, a 7,498 bid and 7,500 ask, $0.30 total fee and 2 points of extra slippage imply $0.50 total cost. The long estimate is +$1.00. A 7,490.25 final would instead yield −$1.475 before broker rounding. Doubling the fee alone gives −$1.775. One additional tick of slippage alone gives −$1.575. Each scenario holds the original side fixed.

The [basketball study](SPEC.md) estimates changes from games. To form `V`, use a timestamped, permitted starting level and reconcile all remaining contributions, publication delays, corrections and awards through the exact contract fixing. A change over seven or 28 days cannot be used directly as a settlement level.

## Private inputs

[The local CLI](../scripts/replay.mjs) reads the four arrays below and `basis.json` under the ignored `private/` directory. It first requires `authorized.json` and a frozen `protocol.json` in the [journal format](PAPER.md#inputs-for-a-future-authorized-source). The permission must cover the replay clock and the input history. The optional `laterQuotes.json` supplies delayed stress checks. The exported `replay()` function is pure scenario arithmetic for already validated inputs and synthetic tests. It cannot verify authorization. Keep these files and console output off the public site. Never include access keys. Each required array must contain one row per identical contract, including flat decisions. Extra fields, unmatched rows and duplicate products with the same expiry stop the entire run.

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

For each forecast, supply the [same independent basis fields](PAPER.md#inputs-for-a-future-authorized-source) as for the journal. The program compares the exact cutoff, implied starting date, security ID, fees, slippage and reconstructed fair level. Official starts must agree across a team's maturities on one issue date. Methodologies must agree for shared fixings. Historical replay takes an externally verified game schedule and total. The journal also cross-checks them against a full daily issue. Replay conservatively reserves all directional contracts in the supplied batch at once, even when their holding periods differ.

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

## Scenario analysis

The program records no fills. It prices a mathematical comparison at the displayed side plus slippage. The optional later snapshot must be quoted strictly after the decision, received by the preset delayed time and at most five seconds old then. Both sides must show at least one whole contract, outside maintenance and before expiry. A missing, stale, ambiguous or invalid book leaves the delayed amounts null. At scoring the journal freezes this observation alongside the result. Independent capture evidence is essential because the program cannot establish when an input file was first assembled.

- `delayedUSD` reprices the original side at the later book. `delayedStressUSD` also doubles fees and adds one tick of slippage. The combined total requires valid delayed quotes for every directional scenario.
- `analysis` reports the count and mean net dollars per eligible opportunity including flats and separately per directional scenario. The comparison to no trade is zero. `forecastMAE` and `midpointMAE` compare mean absolute point errors against the same finals. The midpoint is a forecast benchmark only.
- `maxSettledDrawdownUSD` measures the largest peak-to-trough drop from zero or a later peak after grouping simultaneous final publications. `worstWithoutTeamUSD` and `worstWithoutWeekUSD` are the lowest remaining totals after dropping one team or Monday-start UTC decision week. An omission requires at least two groups.

These checks cannot establish independence, changing depth between observations, intraday drawdown, variation margin, liquidation outcomes, broker rounding, fill rates, account returns or a persistent advantage. Rejected and missing cases belong in the journal coverage counts. No reliable inference about returns is possible from synthetic fixtures.

Contracts from one issue with the same team and fixing must agree on included games. The summary groups overlapping decision-to-publication intervals, including chains of overlaps. This keeps simultaneous positions and common games together. `overlapBlocks` counts these groups. `worstWithoutBlockUSD` removes the most profitable group and stays null with only one. Disjoint groups may still share risk. Legacy journal totals remain readable, with analysis unavailable when older records lack the required diagnostics.

## Synthetic order book stress tests

`syntheticPortfolio(plan, events)` in `scripts/replay.mjs` is an isolated arithmetic exercise. It has no journal, broker connection, quote collector or file input. See the last cases in `tests/node/test_paper.mjs` for runnable examples. The simulator uses the plan's capital, loss limit and minimum edge. All examples use invented values. Never include these orders in forward results.

Supply events in scenario order. Each entry has a unique snapshot ID (`id`), frozen `side`, `requested` contract count, `size`, `fair`, `fee`, `slip`, `marginUSD`, `stressLossUSD`, and best-first `bids` and `asks` arrays of [whole price, whole quantity]. Use an independent arrival book for each ID. Missing depth throws. The simulator walks only levels clearing the edge threshold after costs and cancels any remainder. By default all displayed size remains available. Reported impact measures deterioration from the best quote and is already in the fill price. Slip covers additional adverse movement.

Open lots reserve margin plus the supplied stress loss per contract. Drawdown from the highest marked equity reduces the remaining loss allowance. Profits never raise the original capital ceiling. A later event with `id` and `settlement` closes that position. Net dollars include settled lots only. A marked drawdown reaching the limit or an explicit `{ stop: true }` permanently blocks new entries for the scenario while existing lots still settle. The stop cannot bound losses on open positions. Event order matters, including for simultaneous settlements. This cannot validate the assumed stress loss.

### Intraday scenarios

Run `node --test tests/node/test_paper.mjs` for the executable fixtures. The four scenario tests use invented Micro prices, $200 capital, a $50 drawdown limit, a $0.10 fee and one point of additional slip. Each requests five contracts with fair value 100 against one ask at 94, two at 96 and four at 98. The last level ties after costs so it never fills.

| Independent stress | Result |
| --- | --- |
| 10 competing contracts per second at 0, 100 and 300 ms | 3, 2 and 0 fills |
| Shared $20 stress cap with $5 per contract | Three contracts leave room for one correlated contract |
| Mark at 90 and raise margin to $70 per filled contract | $197.80 equity against $210 required, a $12.20 shortfall |
| Mark at −100 and settle at 100 | $59.20 drawdown triggers a stop despite a final $0.80 gain |

- Set integer `latencyMs` and `competingPerSecond` on an entry. Each defaults to zero. Remove floor(milliseconds × rate / 1000) contracts best first before matching. This deterministic depletion ignores replenishment and competing price changes.
- Set `plan.groupLimitUSD` to require one shared `group` label per entry. Group teams exposed to the same game or scenario together. Gross stress reservations add even on opposite sides until settlement. This is a user-defined exposure cap, not an empirical correlation estimate.
- Supply an event such as `{marks:[{id:'first', level:90, marginUSD:70}]}` with one row per open position. Each optional margin update persists per contract. Until marked, a new lot carries zero open profit. Marks include all modeled costs. Revaluation replaces prior open profit, and settlement replaces that lot's mark with realized profit.
- `openUSD` is total marked open profit and `equityUSD` adds capital and realized profit. `maxCallUSD` tracks the largest shortfall against required margin. Any positive shortfall stops new orders permanently. Actual forced liquidation, margin deposits, price paths between marks and broker-specific maintenance rules are outside this test.
