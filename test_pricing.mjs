import assert from 'node:assert/strict'
import test from 'node:test'
import { price } from './web/pricing.mjs'
import { replay } from './replay.mjs'

const example = { fair: 7515, bid: 7498, ask: 7500, fee: 0.3, slip: 2, size: 'micro' }

test('crosses the spread once and subtracts total fees and slip from each side', () => {
  assert.deepEqual(price(example), { long: 1, short: -2.2, buyBelow: 7510, sellAbove: 7520 })
  assert.deepEqual(price({ ...example, size: 'standard', fee: 7.5, slip: 0.5 }),
    { long: 137.5, short: -182.5, buyBelow: 7513.75, sellAbove: 7516.25 })
})

test('negative levels, zero costs and strict break-even comparisons', () => {
  assert.deepEqual(price({ ...example, fair: -9, bid: -2, ask: 0, fee: 0, slip: 0 }),
    { long: -0.9, short: 0.7, buyBelow: -9, sellAbove: -9 })
  assert.equal(price({ ...example, fair: 7505 }).long, 0)
  assert.equal(price({ ...example, fair: 7493 }).short, 0)
  assert.equal(price({ ...example, fair: 7503.1 + 0.2, fee: 0.33, slip: 0 }).long, 0)
})

test('fails closed on invalid numbers, costs, sizes and non-tradable spreads', () => {
  for (const key of Object.keys(example)) {
    for (const invalid of [null, undefined, false, '', '5', NaN, Infinity, [], {}]) {
      assert.throws(() => price({ ...example, [key]: invalid }))
    }
  }
  for (const invalid of [
    { bid: 7500 }, { ask: 7497 }, { bid: 7479.9 }, { ask: 7500.01 }, { size: 'mini' },
    { fee: -1 }, { slip: -1 }, { fee: 0.0000001 }, { fair: Number.MAX_VALUE },
    { bid: -Number.MAX_SAFE_INTEGER }, { slip: Number.MAX_VALUE },
  ]) assert.throws(() => price({ ...example, ...invalid }))
})

// Invented inputs with a simulated clock. No observed quotes or settlements.
const now = Date.parse('2027-02-03T00:00:00Z')
const id = { team: 'BOS', product: 'BOS4B', securityId: '123', size: 'micro', expiry: '2026-12-22T15:00:00Z' }
const forecast = {
  ...id, source: 'synthetic model', cutoffAt: '2026-12-20T15:00:00Z',
  createdAt: '2026-12-20T15:01:00Z', decisionAt: '2026-12-20T15:05:00Z',
  fair: example.fair, fee: example.fee, slip: example.slip,
}
const quote = {
  ...id, source: 'synthetic book', quotedAt: '2026-12-20T15:04:59Z',
  receivedAt: '2026-12-20T15:04:59.900Z', executable: true,
  bid: example.bid, ask: example.ask, bidSize: 1, askSize: 2,
}
const settlement = {
  ...id, source: 'synthetic final', publishedAt: '2026-12-22T15:00:01Z',
  kind: 'final', level: 7490.25,
}
const run = (f = {}, q = {}, s = {}) => replay(
  [{ ...forecast, ...f }], [{ ...quote, ...q }], [{ ...settlement, ...s }], now,
)[0]

test('settlement can change the result but never the earlier side or expected net', () => {
  const loss = run()
  assert.equal(loss.side, 'long')
  assert.equal(loss.expectedUSD, price(example).long)
  assert.equal(loss.netUSD, -1.475)
  assert.equal(loss.doubleFeeUSD, -1.775)
  assert.equal(loss.extraTickUSD, -1.575)
  const gain = run({}, {}, { level: 7530 })
  assert.equal(gain.side, loss.side)
  assert.equal(gain.expectedUSD, loss.expectedUSD)
  assert.equal(gain.netUSD, 2.5)
})

test('a tie stays flat, and a short enters at the bid', () => {
  const pass = run({ fair: 7505 })
  assert.equal(pass.side, 'flat')
  assert.equal(pass.netUSD, 0)
  assert.equal(pass.doubleFeeUSD, 0)
  const short = run({ fair: 7492 })
  assert.equal(short.side, 'short')
  assert.equal(short.netUSD, 0.275)
  assert.equal(short.extraTickUSD, 0.175)
  const standard = { product: 'BOSB', size: 'standard', expiry: '2027-02-01T15:00:00Z' }
  assert.equal(run(standard, standard, { ...standard, publishedAt: '2027-02-01T15:00:00Z' }).netUSD, -117.8)
})

test('rejects absent, duplicate, unmatched, misidentified or contaminated records', () => {
  for (const rows of [
    [[], [], []], [[forecast], [quote], []], [[forecast], [], [settlement]],
    [[forecast, forecast], [quote], [settlement]], [[forecast], [quote, quote], [settlement]],
    [[forecast], [quote], [settlement, settlement]],
  ]) assert.throws(() => replay(...rows, now))
  assert.throws(() => run({ team: 'LAL' }))
  assert.throws(() => run({ securityId: '124' }))
  assert.throws(() => run({}, {}, { securityId: '124' }))
  assert.throws(() => run({}, { product: 'BOS5B' }))
  assert.throws(() => run({}, {}, { size: 'standard' }))
  assert.throws(() => run({ level: 7490.25 }))
  assert.throws(() => run({}, { source: '' }))
  for (const bad of [
    { product: 'BOSB' }, { team: 'XYZ', product: 'XYZ4B' },
    { expiry: '2026-12-22T14:00:00Z' }, { expiry: '2026-12-23T15:00:00Z' },
  ]) assert.throws(() => run(bad, bad, bad))
})

test('rejects stale, ambiguous, future and out-of-sequence timestamps', () => {
  for (const f of [
    { cutoffAt: '2026-12-20T15:01:01Z' }, { createdAt: '2026-12-20T15:05:01Z' },
    { createdAt: '2026-12-20T14:00:00Z', cutoffAt: '2026-12-20T13:00:00Z' },
    { createdAt: '2026-12-20' }, { cutoffAt: '2026-02-30T15:00:00Z' },
  ]) assert.throws(() => run(f))
  for (const q of [
    { quotedAt: '2026-12-20T15:04:54.999Z' }, { receivedAt: '2026-12-20T15:05:00.001Z' },
    { receivedAt: '2026-12-20T15:04:58Z' },
  ]) assert.throws(() => run({}, q))
  assert.throws(() => run({}, {}, { publishedAt: '2026-12-22T14:59:59Z' }))
  assert.throws(() => run({}, {}, { publishedAt: '2027-02-04T15:00:00Z' }))
})

test('rejects a reported executable quote during Saturday maintenance in Chicago', () => {
  const f = { cutoffAt: '2026-12-19T07:30:00Z', createdAt: '2026-12-19T07:59:00Z' }
  const at = '2026-12-19T08:00:00Z'
  assert.throws(() => run({ ...f, decisionAt: at }, { quotedAt: at, receivedAt: at }), /maintenance/)
})

test('joins independently ordered records by instrument and keeps abstentions', () => {
  const other = { team: 'CHI', product: 'CHI4B', securityId: '456' }
  const results = replay([forecast, { ...forecast, ...other, fair: 7505 }],
    [{ ...quote, ...other }, quote], [settlement, { ...settlement, ...other }], now)
  assert.deepEqual(results.map(r => [r.team, r.side]), [['BOS', 'long'], ['CHI', 'flat']])
})

test('requires costs, executable two-sided depth and a centipoint final', () => {
  for (const f of [{ fee: 0 }, { fee: undefined }, { slip: null }]) assert.throws(() => run(f))
  for (const q of [
    { askSize: 0 }, { bidSize: 1.5 }, { askSize: '1' }, { executable: false }, { bid: 7500 },
  ]) assert.throws(() => run({}, q))
  for (const s of [{ kind: 'daily' }, { level: 7500.001 }, { level: null }]) {
    assert.throws(() => run({}, {}, s))
  }
})
