import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { paper } from '../../scripts/paper.mjs'
import { teams } from '../../scripts/replay.mjs'

// Synthetic records with a controlled clock. No observed books or fills.
const now = Date.parse('2026-12-20T15:05:00Z')
const issuedUtc = '2026-12-20T15:04:00.000Z'
const day = {
  start: '2026-12-20', through: '2026-12-19', issuedUtc,
  teams: Array.from(teams, code => ({ code, 28: { fixtures: [
    { date: '2026-12-21', change: 10 }, { date: '2026-12-22', change: 500 },
  ] } })),
}
const permission = {
  source: 'synthetic grant', researchAndReplay: true,
  validFrom: '2026-12-15T00:00:00Z', validUntil: '2027-01-01T00:00:00Z',
}
const identity = { team: 'BOS', product: 'BOS4B', size: 'micro', securityId: '123' }
const expiry = '2026-12-22T15:00:00Z'
const instrument = {
  ...identity, source: 'synthetic definition', contractMonth: '202612',
  activationAt: '2026-12-14T23:00:00Z', updatedAt: '2026-12-14T20:00:00Z',
  receivedAt: '2026-12-20T14:00:00Z', lastTradeAt: expiry,
}
const quote = {
  ...identity, expiry, source: 'synthetic book', bid: 7498, ask: 7500, bidSize: 1, askSize: 2,
  executable: true, quotedAt: '2026-12-20T15:04:59Z', receivedAt: '2026-12-20T15:04:59.900Z',
}
const basis = {
  ...identity, expiry, source: 'synthetic reconciliation', verified: true, through: day.through,
  cutoffAt: '2026-12-20T15:01:00Z', level: 7500, gameDates: ['2026-12-21'], otherChange: 5,
  entryUSD: 0.15, brokerUSD: 0.05, settlementUSD: 0.1, otherUSD: 0, slip: 2,
}
const final = {
  ...identity, expiry, source: 'synthetic final', kind: 'final', level: 7490.25,
  publishedAt: '2026-12-22T15:00:01Z',
}

function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'courtline-'))
  const put = (name, data) => writeFileSync(join(dir, name + '.json'), JSON.stringify(data))
  const read = () => readFileSync(join(dir, 'paper.jsonl'), 'utf8').trim().split('\n').map(JSON.parse)
  put('instruments', [instrument])
  put('quotes', [quote])
  put('basis', [basis])
  return { put, read, run: (d = day, at = now) => paper(dir, d, at) }
}

test('only private journals are allowed inside the checkout, including through symlinks', async () => {
  // Run a copy so a broken guard cannot write a journal to the actual checkout.
  const root = mkdtempSync(join(tmpdir(), 'courtline-checkout-'))
  for (const dir of ['scripts', 'web', 'private', 'private-copy']) mkdirSync(join(root, dir))
  for (const file of ['scripts/paper.mjs', 'scripts/replay.mjs', 'web/pricing.mjs']) {
    copyFileSync(join(import.meta.dirname, '../..', file), join(root, file))
  }
  const { paper } = await import(join(root, 'scripts/paper.mjs'))
  symlinkSync(join(root, 'web'), join(root, 'private/link'), 'dir')
  for (const dir of ['.', 'web', 'scripts', 'private-copy', 'private/link']) {
    assert.throws(() => paper(join(root, dir), day, now), /private journal directory/, dir)
  }
  assert.equal(paper(join(root, 'private'), day, now).skipped, 30)
})

test('no entitlement records exactly 30 explicit gaps and freezes them across retries', () => {
  const { run, read, put } = setup()
  const first = run()
  assert.equal(first.skipped, 30)
  assert.deepEqual(first.reasons, { no_entitlement: 30 })
  assert.equal(first.netUSD, null)
  put('authorized', permission)
  assert.deepEqual(run(), first)
  assert.equal(read().length, 1)
  assert.equal(new Set(read()[0].rows.map(r => r.team)).size, 30)
  assert.ok(read()[0].rows.every(r => r.quote === null))
})

test('incomplete forecast, absent records and invalid input still record all teams', () => {
  for (const [name, value] of [['authorized', { ...permission, researchAndReplay: false }],
    ['instruments', []], ['instruments', [instrument, instrument]], ['quotes', []],
    ['quotes', [quote, quote]], ['basis', []], ['basis', [null]], ['quotes', {}]]) {
    const { run, put } = setup()
    put('authorized', permission)
    put(name, value)
    assert.equal(run().skipped, 30)
  }
  const { run, put } = setup()
  put('authorized', permission)
  assert.equal(run({ start: day.start }).skipped, 30)
})

test('rejects old, future, pre-forecast and unverified quotes or incomplete costs and schedule', () => {
  for (const [name, bad] of [
    ...[{ quotedAt: issuedUtc }, { quotedAt: '2026-12-20T15:04:54Z' },
      { receivedAt: '2026-12-20T15:05:01Z' }, { executable: false }, { askSize: 0 },
      { securityId: '999' }, { bid: 7500 }].map(b => ['quotes', { ...quote, ...b }]),
    ...[{ verified: false }, { brokerUSD: null }, { entryUSD: -1 }, { slip: undefined },
      { gameDates: [] }, { otherChange: undefined }, { through: '2026-12-18' },
      { cutoffAt: '2026-12-20T15:04:01Z' }].map(b => ['basis', { ...basis, ...b }]),
  ]) {
    const { run, put } = setup()
    put('authorized', permission)
    put(name, [bad])
    assert.equal(run().decisions, 0, JSON.stringify(bad))
  }
})

test('one pre-expiry decision, only in-window games, later final and cost stresses exactly once', () => {
  const { run, put, read } = setup()
  put('authorized', permission)
  put('settlements', [final])
  const first = run()
  assert.equal(first.long, 1)
  assert.equal(first.pending, 1)
  assert.equal(first.skipped, 29)
  assert.equal(first.scored, 0)
  assert.equal(first.netUSD, null)
  const row = read()[0].rows.find(r => r.team === 'BOS')
  assert.equal(row.forecast.fair, 7515)
  assert.equal(row.expectedUSD, 1)
  const next = { ...day, start: '2026-12-21', through: day.start, issuedUtc: '2026-12-21T15:04:00Z' }
  assert.equal(run(next, now + 86400000).reasons.already_decided, 1)
  const later = Date.parse(final.publishedAt)
  put('settlements', [{ ...final, kind: 'daily' }])
  assert.equal(run(next, later).pending, 1)
  put('settlements', [final])
  const scored = run(next, later)
  assert.equal(scored.scored, 1)
  assert.equal(scored.netUSD, -1.475)
  assert.equal(scored.pending, 0)
  assert.deepEqual(run(next, later), scored)
  assert.equal(read().length, 3)
  assert.equal(read().at(-1).result.extraTickUSD, -1.575)
})

test('an expired grant, stale forecast, changed schedule or postseason exposure blocks a decision', () => {
  for (const [auth, d] of [
    [{ ...permission, validUntil: new Date(now).toISOString() }, day],
    [{ ...permission, validFrom: issuedUtc }, day],
    [permission, { ...day, issuedUtc: '2026-12-20T13:00:00Z' }],
    [permission, { ...day, lastRegularGame: '2026-12-21' }],
    [permission, { ...day, teams: day.teams.slice(1) }],
    [permission, { ...day, teams: day.teams.map(t => ({ ...t, 28: { ...t[28], games: 3 } })) }],
  ]) {
    const { run, put } = setup()
    put('authorized', auth)
    assert.equal(run(d).decisions, 0)
  }
})

test('short and flat forecasts remain distinct without treating abstention as cash profit', () => {
  for (const [level, side] of [[7475, 'short'], [7490, 'flat']]) {
    const { run, put } = setup()
    put('authorized', permission)
    put('basis', [{ ...basis, level }])
    assert.equal(run()[side], 1)
    put('settlements', [final])
    const totals = run(day, Date.parse(final.publishedAt))
    assert.equal(totals.scored, 1)
    assert.equal(totals.netUSD, side === 'short' ? 0.275 : null)
  }
})

test('a revised expiry under a different weekly digit cannot reuse a still-open security ID', () => {
  const { run, put } = setup()
  put('authorized', permission)
  assert.equal(run().long, 1)
  const next = { ...day, start: '2026-12-21', through: day.start, issuedUtc: '2026-12-21T15:04:00Z' }
  const product = 'BOS5B'
  const expiry = '2026-12-29T15:00:00Z'
  put('instruments', [{ ...instrument, product, lastTradeAt: expiry, receivedAt: '2026-12-21T14:00:00Z' }])
  put('quotes', [{ ...quote, product, expiry, quotedAt: '2026-12-21T15:04:59Z', receivedAt: '2026-12-21T15:04:59Z' }])
  put('basis', [{ ...basis, product, expiry, through: day.start, cutoffAt: '2026-12-21T15:01:00Z',
    gameDates: ['2026-12-21', '2026-12-22'] }])
  const second = run(next, now + 86400000)
  assert.equal(second.reasons.invalid_inputs, 1)
  assert.equal(second.pending, 1)
})

function monthlyPair(others = []) {
  const journal = setup()
  const { put } = journal
  const expiry = '2027-01-04T15:00:00Z'
  const ids = [{ product: 'BOSBM', size: 'micro', securityId: '123' },
    { product: 'BOSB', size: 'standard', securityId: '456' }, ...others]
  put('authorized', { ...permission, validUntil: '2027-02-01T00:00:00Z' })
  put('instruments', ids.map(id => ({ ...instrument, ...id, lastTradeAt: expiry })))
  put('quotes', ids.map(id => ({ ...quote, ...id, expiry })))
  const bases = ids.map(id => ({ ...basis, ...id, expiry, gameDates: ['2026-12-21', '2026-12-22'] }))
  put('basis', bases)
  const finals = ids.map(id => ({ ...final, ...id, expiry, publishedAt: expiry }))
  return { ...journal, bases, finals, at: Date.parse(expiry) }
}

test('conflicting starting levels or forecasts skip only the affected team and fixing', () => {
  for (const conflict of [{ level: 6000 }, { otherChange: 4 }, { level: 6000, otherChange: 1505 }]) {
    const { put, run, read, bases } = monthlyPair([{ team: 'CHI', product: 'CHIBM', securityId: '789' }])
    put('basis', [bases[0], { ...bases[1], ...conflict }, bases[2]])
    const summary = run()
    assert.equal(summary.decisions, 1)
    assert.equal(summary.reasons.conflicting_basis, 2)
    const { rows } = read()[0]
    assert.equal(rows.find(row => row.team === 'CHI').side, 'long')
    assert.ok(rows.filter(row => row.team === 'BOS').every(row => row.quote === null && !row.side))
    put('basis', bases)
    assert.deepEqual(run(), summary)
  }
})

test('a shared valuation allows different costs and excludes invalid rows from comparison', () => {
  const { put, run, bases } = monthlyPair()
  put('basis', [bases[0], { ...bases[1], entryUSD: 5, settlementUSD: 2, slip: 1 }])
  assert.equal(run().decisions, 2)
  const other = monthlyPair()
  other.put('basis', [bases[0], { ...bases[1], level: 6000, verified: false }])
  assert.equal(other.run().decisions, 1)
})

test('a later listing cannot change the termination already frozen for the other size', () => {
  const { put, run, finals } = monthlyPair()
  put('instruments', [{ ...instrument, product: 'BOSBM', lastTradeAt: finals[0].expiry }])
  assert.equal(run().decisions, 1)
  const next = { ...day, start: '2026-12-21', through: day.start, issuedUtc: '2026-12-21T15:04:00Z' }
  const id = { product: 'BOSB', size: 'standard', securityId: '456' }
  const expiry = '2027-01-05T15:00:00Z'
  put('instruments', [{ ...instrument, ...id, lastTradeAt: expiry, receivedAt: '2026-12-21T14:00:00Z' }])
  put('quotes', [{ ...quote, ...id, expiry, quotedAt: '2026-12-21T15:04:59Z', receivedAt: '2026-12-21T15:04:59Z' }])
  put('basis', [{ ...basis, ...id, expiry, through: day.start, cutoffAt: '2026-12-21T15:01:00Z',
    gameDates: ['2026-12-21', '2026-12-22'] }])
  assert.equal(run(next, now + 86400000).reasons.invalid_inputs, 1)
})

test('contradictory finals leave both contracts pending without changing the frozen decisions', () => {
  const { put, run, read, finals, at } = monthlyPair()
  put('settlements', [finals[0], { ...finals[1], level: 7600 }])
  assert.equal(run().long, 2)
  const first = read()[0]
  const conflict = run(day, at)
  assert.equal(conflict.pending, 2)
  assert.equal(conflict.netUSD, null)
  assert.deepEqual(read(), [first])
  put('settlements', finals)
  assert.equal(run(day, at).scored, 2)
  assert.deepEqual(read()[0], first)
})

test('a later final must match the journal even if the first final leaves the source file', () => {
  const { put, run, read, finals, at } = monthlyPair()
  assert.equal(run().pending, 2)
  put('settlements', [finals[0]])
  const partial = run(day, at)
  assert.equal(partial.scored, 1)
  assert.equal(partial.pending, 1)
  put('settlements', [{ ...finals[1], level: 7600 }])
  assert.deepEqual(run(day, at), partial)
  assert.equal(read().length, 2)
  put('settlements', [finals[1]])
  assert.equal(run(day, at).scored, 2)
  assert.equal(read().length, 3)
})

test('an unpublished final cannot block a valid release for the other size', () => {
  const { put, run, finals, at } = monthlyPair()
  assert.equal(run().pending, 2)
  put('settlements', [finals[0], { ...finals[1], level: 7600, publishedAt: new Date(at + 1).toISOString() }])
  assert.equal(run(day, at).scored, 1)
  assert.equal(run(day, at + 1).pending, 1)
})
