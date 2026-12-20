# One-contract paper replay

**Real coverage on December 20, 2026 was zero matched contracts.** No permitted quote and settlement history was available here. The initial NBA listings had yet to expire. The tests use invented prices, dates and identifiers with a simulated clock. They demonstrate the calculation only. See the [market evidence and access limits](MARKETS.md).

## Calculation

The browser and replay share [price](web/pricing.mjs). One hypothetical contract crosses the book once and stays open to final cash settlement. Let `m` be dollars per index point, `V` the forecast final **level** and `C = fee + m × slip` the total cost in dollars beyond the displayed spread. [CME SER 9835, Exhibits 1–3](https://www.cmegroup.com/notices/ser/2026/11/ser-9835.pdf#page=2) specifies $0.10 per point for Micro and $10 for standard, whole-point outright quotes and final settlement to 0.01 point.

| Paper side | Estimated net USD | Strict condition for a positive estimate |
| --- | ---: | --- |
| Long | `m × (V − ask) − C` | `ask < V − C/m` |
| Short | `m × (bid − V) − C` | `bid > V + C/m` |

If neither side clears costs, record a flat decision worth $0. Equalities break even. Integer arithmetic uses forecasts rounded to six decimals and costs with at most six decimals. Thresholds are continuous. The highest qualifying whole ask is `ceil(buyBelow) − 1` and the lowest qualifying whole bid is `floor(sellAbove) + 1`.

**Synthetic example.** A Micro forecast of 7,515, a 7,498 bid and 7,500 ask, $0.30 total fee and 2 points of extra slippage imply $0.50 total cost. The long estimate is +$1.00. A 7,490.25 final would instead yield −$1.475 before broker rounding. Doubling the fee alone gives −$1.775. One additional tick of slippage alone gives −$1.575. Each scenario holds the original side fixed.

The [basketball study](SPEC.md) estimates changes from games. To form `V`, use a timestamped, permitted starting level and reconcile all remaining contributions, publication delays, corrections and awards through the exact contract fixing. A change over seven or 28 days cannot be used directly as a settlement level.

## Private inputs

[The local CLI](replay.mjs) reads three ignored JSON arrays under `private/` beside the script. Keep these files and console output off the public site. Never include access keys. Each array must contain one row per identical contract, including flat decisions. Extra fields, unmatched rows and duplicate products with the same expiry stop the entire run.

Every row needs the following fields.

| Field | Meaning |
| --- | --- |
| `team`, `product`, `size` | CME team abbreviation, product root and either `micro` or `standard`. Boston examples are `BOS` with `BOSBM`, `BOS1B` through `BOS5B`, or `BOSB` for standard. |
| `securityId`, `expiry` | Exact CME security ID as a positive decimal string and scheduled trading termination as a UTC timestamp. Verify both against the dated listing. |
| `source` | Nonblank reference to a privately retained forecast version, book snapshot or official release as appropriate. |

Use UTC strings such as `2026-12-20T15:04:59.900Z` or `2026-12-20T15:05:00Z`. Prices, fees, slippage and depths must be JSON numbers. Each file also needs these specific fields.

| File | Additional fields |
| --- | --- |
| `forecasts.json` | `cutoffAt` for the latest information used, `createdAt` for the frozen forecast and `decisionAt` for its preselected decision time. Include `fair` (V), positive `fee` in USD for all entry, broker, clearing, settlement and carrying costs, and nonnegative `slip` in points. |
| `quotes.json` | Exchange time `quotedAt`, local receipt time `receivedAt`, `executable` set to true, signed integer `bid` below `ask`, and positive whole contract counts `bidSize` and `askSize`. Check open status, halts and feed continuity before marking a quote executable. |
| `settlements.json` | `kind` set to `"final"`, official final `level` and actual `publishedAt`. Exclude daily marks and provisional levels. Keep delayed releases separate from scheduled expiry. |

The [synthetic test fixture](test_pricing.mjs) shows all fields. Use only authorized records. Preserve every preselected opportunity and its raw source independently so omitted, rejected and pending cases can be counted.

## Timing and verification

The replay requires the following order.

```text
cutoffAt ≤ createdAt < quotedAt ≤ receivedAt ≤ decisionAt < expiry ≤ publishedAt ≤ replay clock
```

Research limits at decision time are 24 hours for the input cutoff, one hour for the forecast and five seconds for the exchange quote. The sample starts at 00:00 UTC on December 15, 2026. The code screens regular Globex maintenance, 9 a.m. Chicago termination and plausible serial or Tuesday weekly dates. These checks cannot authenticate timestamps, licenses, holidays, special sessions, exact weekly listings or the first trading day of a month. Confirm those from the source records.

Verified with Node 24.16.0 using `node --test test_pricing.mjs`. Running `node replay.mjs` prints local JSON with contract and entry counts plus each decision, expected net, final net and two independent cost stresses in USD. Missing files or invalid records produce a nonzero exit without partial results. The CLI has no order connection.

One snapshot assumes an immediate fill for one contract at the displayed side plus slippage. The replay omits changing depth, execution delay, daily variation margin, forced liquidation and broker rounding. It cannot establish fill rates, account returns or a persistent advantage.
