import assert from 'node:assert/strict'
import test from 'node:test'
import { price } from './web/pricing.mjs'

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
