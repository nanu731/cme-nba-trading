import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { concentration, feeWarning, project, scan, staleEntries } from '../../web/scanner.mjs'
import { names } from '../../web/logos.mjs'

const issue = JSON.parse(readFileSync(new URL('../../web/daily.json', import.meta.url)))
const checks = JSON.parse(readFileSync(new URL('../../web/checks.json', import.meta.url)))
const close = checks.days.find(day => day.date === issue.through)
const first = '2026-12-21'
const zero = { size: 'micro', fee: '0', slip: '0' }
const team = (rows, code) => rows.find(row => row.code === code)

test('matches closes by team, includes Cup points and excludes games on the fixing date', () => {
  const reversed = { ...close, rows: [...close.rows].reverse() }
  const rows = project(issue, reversed, '2026-12-22')
  assert.equal(rows.length, 30)
  assert.equal(team(rows, 'BOS').base, 9043)
  assert.equal(team(rows, 'DAL').games, 0)
  for (const t of issue.teams) {
    const base = team(close.rows, t.code).estimate
    const fixtures = t[28].fixtures.filter(f => f.date < '2026-12-22')
    const change = fixtures.reduce((sum, f) => sum + f.change, 0)
    assert.deepEqual(team(rows, t.code), { code: t.code, base, fixtures, games: fixtures.length, change, fair: base + change })
  }
  for (const row of project(issue, close, '2027-01-17')) {
    assert(Math.abs(row.change - team(issue.teams, row.code)[28].estimate) < 1e-8)
  }
})

test('the last regular-season day is a valid fixing even when only one day remains', () => {
  const end = structuredClone(issue)
  end.lastRegularGame = first
  for (const t of end.teams) {
    const fixtures = t[28].fixtures.filter(f => f.date <= first)
    const estimate = fixtures.reduce((sum, f) => sum + f.change, 0)
    for (const days of [7, 28]) Object.assign(t[days], { games: fixtures.length, estimate })
    t[28].fixtures = fixtures
  }
  assert.deepEqual(project(end, close, first), project(issue, close, first))
  assert.throws(() => project(end, close, '2026-12-22'), RangeError)
})

test('rejects invalid dates, unmatched closes and broken schedules before pricing', () => {
  for (const date of [issue.start, '2026-12-32', '2027-01-18', '2027-1-01']) {
    assert.throws(() => project(issue, close, date), RangeError)
  }
  const [one, ...rows] = close.rows
  for (const bad of [undefined, checks.days[0], { ...close, rows },
    { ...close, rows: [...rows, rows[0]] }, { ...close, rows: [...rows, { ...one, estimate: one.estimate + 1 }] }]) {
    assert.throws(() => scan(issue, bad, first, zero, {}), RangeError)
  }
  for (const patch of [{ opp: 'BOS' }, { change: NaN }, { change: 999 }, { date: issue.through }]) {
    const bad = structuredClone(issue)
    Object.assign(team(bad.teams, 'ATL')[28].fixtures[0], patch)
    assert.throws(() => project(bad, close, first), RangeError)
  }
  // The four-week total still matches when a later game's estimate moves into week one.
  const swapped = structuredClone(issue)
  const games = team(swapped.teams, 'BOS')[28].fixtures
  const later = games.find(f => f.date >= '2026-12-27')
  const earlier = games[0]
  ;[earlier.change, later.change] = [later.change, earlier.change]
  assert.throws(() => project(swapped, close, first), RangeError)
})

// All quotes and costs below are synthetic.
test('derives per-game hurdles from executable sides and re-prices both tails after costs', () => {
  const quotes = { ATL: { bid: '8013', ask: '8015' }, DAL: { bid: '8037', ask: '8039' } }
  const rows = scan(issue, close, '2026-12-22', { size: 'micro', fee: '.30', slip: '2' }, quotes)
  const a = team(rows, 'ATL')
  assert.equal(a.games, 1)
  assert.deepEqual(a.hurdles, { long: 8020 - a.base, short: 8008 - a.base })
  assert(Math.abs(a.tails.low.short - a.short - 12.0853306) < 1e-8)
  assert(Math.abs(a.tails.high.long - a.long - 12.3282259) < 1e-8)
  assert(a.tails.high.short < 0 && a.short > 0)
  assert.equal(team(rows, 'DAL').hurdles, null)
  assert.equal(team(rows, 'DAL').tails, null)
  assert.equal(team(rows, 'BOS').hurdles, undefined)
})

test('a thin cohort has break-even arithmetic but no borrowed scenario', () => {
  const [r] = scan(issue, close, '2027-01-17', zero, { BKN: { bid: '5999', ask: '6000' } })
  assert(r.games > 14)
  assert.equal(r.tails, null)
  assert.equal(r.hurdles.short, (5999-r.base)/r.games)
})

test('standard and Micro costs convert to different thresholds on the same games', () => {
  const quote = { BOS: { bid: '9106', ask: '9108' } }
  const row = size => scan(issue, close, '2026-12-26', { size, fee: '.30', slip: '2' }, quote)[0]
  const a = row('standard'), m = row('micro')
  assert(a.games > 1)
  assert(Math.abs(a.hurdles.short * a.games - (9106 - 2.03 - a.base)) < 1e-9)
  assert(Math.abs((m.hurdles.long - a.hurdles.long) * a.games - 2.97) < 1e-9)
})

test('crosses each spread, charges costs and keeps the original side when its strongest game is removed', () => {
  const [bos, bkn] = scan(issue, close, '2026-12-26', { size: 'micro', fee: '.30', slip: '2' }, {
    BOS: { bid: '9106', ask: '9108' }, BKN: { bid: '5998', ask: '6000' },
  })
  assert.deepEqual([bos.code, bos.side, bos.long, bos.short, bos.best], ['BOS', 'long', 1.5176617, -2.7176617, 1.5176617])
  assert.deepEqual([bos.buyBelow, bos.sellAbove], [9123.176617, 9133.176617])
  assert.deepEqual([bos.driver, bos.stress], [bos.fixtures[1], -2.8553602])
  assert.deepEqual([bkn.code, bkn.side, bkn.long, bkn.short, bkn.best], ['BKN', 'short', -1.8540732, 0.6540732, 0.6540732])
  assert.deepEqual([bkn.driver, bkn.stress], [bkn.fixtures[2], -8.6039008])
})

test('ranks the requested net, shares ties and leaves break-even and losing rows as passes', () => {
  const quotes = {
    DAL: { bid: '8042', ask: '8044' }, CHA: { bid: '6262', ask: '6264' },
    DEN: { bid: '7380', ask: '7381' }, CHI: { bid: '6468', ask: '6472' },
  }
  const rows = scan(issue, close, first, zero, quotes)
  assert.deepEqual(rows.slice(0, 4).map(r => [r.code, r.rank, r.side, r.best]), [
    ['CHA', 1, 'short', 1], ['DAL', 1, 'long', 1], ['DEN', 3, 'pass', 0], ['CHI', 4, 'pass', -0.2],
  ])
  assert(rows.slice(0, 4).every(r => r.driver === null && r.stress === null))
  const unranked = rows.slice(4).map(r => names[r.code])
  assert.deepEqual(unranked, [...unranked].sort())
  for (const [order, codes] of [['long', ['DAL', 'DEN', 'CHI', 'CHA']], ['short', ['CHA', 'DEN', 'CHI', 'DAL']]]) {
    const sorted = scan(issue, close, first, zero, quotes, order)
    assert.deepEqual(sorted.slice(0, 4).map(r => r.code), codes)
    assert.deepEqual(sorted.slice(0, 4).map(r => r.rank), [1, 2, 3, 4])
  }
})

test('accepts signed whole quotes and six decimal costs, with no driver for an adverse game', () => {
  const [row] = scan(issue, close, first, { size: 'standard', fee: '0.000001', slip: '0.000002' },
    { ATL: { bid: '-1', ask: '+1' } })
  assert.deepEqual([row.side, row.best, row.driver, row.stress], ['long', 79916.319129, null, null])
})

test('blank and malformed quotes stay unranked without hiding a valid team', () => {
  const rows = scan(issue, close, first, zero, {
    CLE: { bid: '6805', ask: '6806' }, CHI: { bid: '', ask: '' },
    BOS: { bid: '', ask: '2' }, ATL: { bid: '1', ask: '' }, BKN: { bid: '1', ask: '1' },
    DAL: { bid: '2', ask: '1' }, DEN: { bid: '1.5', ask: '2' }, DET: { bid: '1e2', ask: '110' },
    LAL: { bid: 1, ask: '2' }, MIN: { bid: '1', ask: '9007199254740991' },
  })
  assert.equal(rows.length, 30)
  const [valid] = rows
  assert.deepEqual([valid.code, valid.side, valid.driver, valid.stress], ['CLE', 'pass', null, null])
  assert(rows.slice(1).every(r => r.rank === undefined && r.best === undefined))
  for (const code of ['CHI', 'NYK']) assert.equal(team(rows, code).error, '')
  for (const code of ['BOS', 'ATL', 'BKN', 'DAL', 'DEN', 'DET', 'LAL', 'MIN']) assert(team(rows, code).error, code)
})

test('requires explicit valid global costs and size even without quotes', () => {
  for (const field of ['fee', 'slip']) {
    for (const value of ['', ' ', undefined, null, 0, '-1', '0.0000001', '1e2', 'Infinity', '9007199254740991']) {
      assert.throws(() => scan(issue, close, first, { ...zero, [field]: value }, {}), RangeError)
    }
  }
  assert.throws(() => scan(issue, close, first, { ...zero, size: 'mini' }, {}), RangeError)
})

test('stress tests keep the better side and charge the spread only once', () => {
  const quotes = {
    DAL: { bid: '8042', ask: '8044' }, CHA: { bid: '6262', ask: '6264' },
    DEN: { bid: '7380', ask: '7381' },
  }
  for (const [size, fee, tick] of [['micro', '.30', .1], ['standard', '30', 10]]) {
    const rows = scan(issue, close, first, { size, fee, slip:'2' }, quotes)
    for (const code of ['DAL','CHA']) {
      const row = team(rows, code)
      assert.equal(row.doubleCosts, 0)
      assert.equal(row.worsePrice, 4*tick)
    }
    assert.equal(team(rows, 'DEN').side, 'pass')
    assert.equal(team(rows, 'DEN').doubleCosts, null)
    assert.equal(team(rows, 'DEN').worsePrice, null)
  }
})

test('counts long and short opponents once per game across all positive teams regardless of sort', () => {
  const quotes = { ATL:{bid:'8013',ask:'8015'}, OKC:{bid:'0',ask:'1'}, DAL:{bid:'8037',ask:'8039'} }
  const risk = () => concentration(scan(issue,close,'2026-12-22',zero,quotes,'long'))
  assert.deepEqual(risk(), { positive:3, linked:2, games:1 })
  quotes.OKC = {bid:'19999',ask:'20000'}
  assert.deepEqual(risk(), { positive:3, linked:0, games:0 })
  quotes.OKC = {bid:'0',ask:''}
  assert.deepEqual(risk(), { positive:2, linked:0, games:0 })
})

test('warns below the exchange-only entry plus delivery example even with high slippage', () => {
  for (const [size, amount] of [['micro',.2], ['standard',7]]) {
    assert.equal(feeWarning({size,fee:String(amount),slip:'0'}), null)
    assert.equal(feeWarning({size,fee:'0',slip:'100'}), amount)
  }
})

test('manual entries older than five seconds trigger a warning based on the oldest side', () => {
  const quotes = { ATL:{times:{bid:new Date(0),ask:new Date(4900)}}, OKC:{times:{bid:new Date(4900),ask:new Date(5000)}} }
  const rows = [{code:'ATL'}, {code:'OKC'}]
  assert.equal(staleEntries(rows,quotes,5000), 0)
  assert.equal(staleEntries(rows,quotes,5001), 1)
  assert.equal(staleEntries(rows,quotes,10001), 2)
})
