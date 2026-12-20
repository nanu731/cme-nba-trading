import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { calendar, spreadPrice } from '../../web/pricing.mjs'

const daily = JSON.parse(readFileSync(new URL('../../web/daily.json', import.meta.url)))
const near = '2026-12-22', far = '2027-01-12'

test('the next Tuesday is a separate window, with no double-counting', () => {
  const rows = calendar(daily,near,far)
  const boston = rows.find(t=>t.code==='BOS')
  assert.equal(boston.early.length,1)
  assert.equal(boston.first.toFixed(2),'13.60')
  assert.deepEqual([0,1,2].map(n=>rows.filter(t=>t.early.length===n).length),[1,18,11])
  for (const t of rows) {
    assert(t.early.every(f=>f.date>=daily.start && f.date<near))
    assert(t.later.every(f=>f.date>=near && f.date<far))
    assert(Math.abs(t.last-t.first-t.extra)<1e-8)
    assert.notEqual(t.early.length, daily.teams.find(r=>r.code===t.code)['7'].games)
  }
  const end=calendar(daily,near,'2027-01-17')
  for (const t of end) {
    assert(Math.abs(t.last-daily.teams.find(r=>r.code===t.code)['28'].estimate)<1e-8)
  }
})

test('invalid, reversed or incomplete fixtures and out-of-range dates are blocked', () => {
  for(const [a,b] of [[far,near],[near,near],[daily.start,far],[near,'2027-01-18'],['2026-12-32',far]]) {
    assert.throws(()=>calendar(daily,a,b))
  }
  for(const patch of [{change:NaN},{opp:'XXX'},{date:daily.through},{venue:2},{change:4000}]) {
    const bad = structuredClone(daily)
    Object.assign(bad.teams[0]['28'].fixtures[0],patch)
    assert.throws(()=>calendar(bad,near,far))
  }
  const missing = structuredClone(daily)
  missing.teams[0]['28'].fixtures.pop()
  assert.throws(()=>calendar(missing,near,far))
  const changed = structuredClone(daily)
  changed.teams.find(t=>t.code==='BOS')['28'].fixtures[0].date=near
  assert.throws(()=>calendar(changed,near,far))
})

test('calendar crosses both books once and charges combined fees and slippage', () => {
  const pair = {nearBid:7350,nearAsk:7352,farBid:7387,farAsk:7390,
    size:'micro',fair:52,fee:0.8,slip:4}
  const result = spreadPrice(pair)
  assert.equal(result.ask,40)
  assert.equal(result.bid,35)
  assert.equal(result.long,0)
  assert.equal(result.short,-2.9)
  assert.equal(spreadPrice({...pair,fair:22}).short,.1)
  assert.throws(()=>spreadPrice({...pair,nearBid:7353}))
  assert.throws(()=>spreadPrice({...pair,farAsk:7390.1}))
  assert.throws(()=>spreadPrice({...pair,fee:0}))
})
