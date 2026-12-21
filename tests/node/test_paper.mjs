import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { paper } from '../../scripts/paper.mjs'
import * as analysis from '../../scripts/replay.mjs'
import { teams } from '../../scripts/replay.mjs'

// Synthetic records with a controlled clock. No observed books or fills.
const now = Date.parse('2026-12-20T15:05:00Z')
const issuedUtc = '2026-12-20T15:04:00.000Z'
const day = {
  start: '2026-12-20', through: '2026-12-19', issuedUtc,
  lastRegularGame: '2027-04-11',
  teams: Array.from(teams, (code, i) => {
    const opp = [...teams][i ^ 1], venue = i % 2 ? 1 : -1
    return { code, 7: { games: 2, estimate: 510 }, 28: { games: 2, estimate: 510, fixtures: [
      { date: '2026-12-21', change: 10, opp, venue }, { date: '2026-12-22', change: 500, opp, venue },
    ] } }
  }),
}
const permission = {
  source: 'synthetic grant', researchAndReplay: true,
  validFrom: '2026-12-15T00:00:00Z', validUntil: '2027-01-01T00:00:00Z',
}
const protocol = {
  source: 'synthetic plan', frozenAt: '2026-12-19T00:00:00Z',
  minimumEdgeUSD: 0, delayMs: 2000, capitalUSD: 200, lossLimitUSD: 50,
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
  officialSource: 'synthetic official', scheduleSource: 'synthetic schedule', newsSource: 'synthetic news',
  calendarSource: 'synthetic calendar', costSource: 'synthetic fees', marginSource: 'synthetic margin',
  methodology: 'synthetic original', methodologyFrom: '2026-12-01', methodologyThrough: '2026-12-30',
  marginUSD: 50, stressLossUSD: 20, lastRegularGame: day.lastRegularGame, gameChange: 10, gameOpponents: ['ATL'],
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
  put('protocol', protocol)
  put('instruments', [instrument])
  put('quotes', [quote])
  put('basis', [basis])
  return { dir, put, read, run: (d = day, at = now) => paper(dir, d, at) }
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
  const bases = ids.map(id => ({ ...basis, ...id, expiry, gameDates: ['2026-12-21', '2026-12-22'],
    gameChange: 510, gameOpponents: Array(2).fill(id.team === 'CHI' ? 'CLE' : 'ATL'),
    methodology: 'synthetic amendment', methodologyFrom: '2026-12-31', methodologyThrough: '2027-01-31' }))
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

test('an authorized forecast still needs contemporaneous evidence and an exact fixture match', () => {
  for (const bad of [
    { officialSource: '' }, { scheduleSource: null }, { newsSource: ' ' }, { calendarSource: null },
    { costSource: '' }, { marginSource: '' }, { marginUSD: 0 }, { stressLossUSD: null },
    { methodology: '' }, { methodologyFrom: '2026-12-23' }, { methodologyThrough: '2026-12-21' },
    { gameOpponents: ['CHI'] }, { gameChange: 11 }, { lastRegularGame: '2026-12-21' },
    { level: 7500.001 }, { expiry: final.expiry, lastTradeAt: final.expiry },
  ]) {
    const { put, run } = setup()
    put('authorized', permission)
    put('basis', [{ ...basis, ...bad }])
    assert.equal(run().decisions, 0, JSON.stringify(bad))
  }
  const { put, run } = setup()
  put('authorized', permission)
  assert.equal(run({ ...day, lastRegularGame: undefined }).decisions, 0)
})

test('a fixing after the amendment needs reconciled methodology even when old coverage extends beyond it', () => {
  const { put, run, bases } = monthlyPair()
  put('basis', bases.map(b => ({ ...b, methodologyFrom: '2026-12-01' })))
  assert.equal(run().decisions, 0)
})

test('no plan, retrospective or unsafe risk inputs cannot qualify an observation', () => {
  for (const bad of [null, { ...protocol, frozenAt: issuedUtc }, { ...protocol, capitalUSD: 69.99 },
    { ...protocol, lossLimitUSD: 19 }, { ...protocol, delayMs: 0 }, { ...protocol, minimumEdgeUSD: -1 }]) {
    const { put, run } = setup()
    put('authorized', permission)
    put('protocol', bad)
    assert.equal(run().decisions, 0)
  }
  const { put, run } = setup()
  put('authorized', permission)
  put('protocol', { ...protocol, minimumEdgeUSD: 1 })
  assert.equal(run().flat, 1)
  put('settlements', [final])
  assert.equal(run(day, Date.parse(final.publishedAt)).netUSD, null)
})

test('reserve the whole batch together, including both sizes, or decline its directional risk', () => {
  const { put, run } = monthlyPair()
  put('protocol', { ...protocol, capitalUSD: 139.99 })
  assert.equal(run().reasons.risk_limit, 2)
})

test('an official start is shared across different expiries of the same team', () => {
  const { put, run, bases } = monthlyPair()
  put('instruments', [instrument, { ...instrument, product: 'BOSB', size: 'standard', securityId: '456',
    lastTradeAt: bases[1].expiry }])
  put('quotes', [quote, { ...quote, product: 'BOSB', size: 'standard', securityId: '456', expiry: bases[1].expiry }])
  put('basis', [basis, { ...bases[1], level: 7540 }])
  assert.equal(run().reasons.conflicting_basis, 2)
})

const later = { ...quote, quotedAt: '2026-12-20T15:05:01Z', receivedAt: '2026-12-20T15:05:02Z',
  bid: 7518, ask: 7520 }

test('hold the original side under a later book and simultaneous cost shocks', () => {
  const { put, run, read } = setup()
  put('authorized', permission)
  put('settlements', [final])
  put('laterQuotes', [later])
  assert.equal(run().long, 1)
  const summary = run(day, Date.parse(final.publishedAt))
  const scored = read().at(-1)
  assert.deepEqual(scored.laterQuote, later)
  assert.equal(scored.result.side, 'long')
  assert.equal(scored.result.delayedUSD, -3.475)
  assert.equal(scored.result.delayedStressUSD, -3.875)
  assert.equal(summary.researchOnly, true)
  assert.equal(summary.analysis.perOpportunityUSD, -1.475)
  assert.equal(summary.analysis.maxSettledDrawdownUSD, 1.475)
  assert.equal(summary.analysis.midpointMAE, 8.75)
  assert.equal(summary.analysis.forecastMAE, 24.75)
})

test('unavailable delayed depth stays missing, never substituted or backfilled', () => {
  for (const book of [[], [quote], [later, later], [{ ...later, bidSize: 0 }], [{ ...later, securityId: '456' }],
    [{ ...later, receivedAt: '2026-12-20T15:05:02.001Z' }], [{ ...later, executable: false }]]) {
    const { put, run, read } = setup()
    put('authorized', permission)
    put('settlements', [final])
    put('laterQuotes', book)
    run()
    const summary = run(day, Date.parse(final.publishedAt))
    assert.equal(summary.analysis.delayedStressUSD, null)
    put('laterQuotes', [later])
    assert.deepEqual(run(day, Date.parse(final.publishedAt)), summary)
    assert.equal(read().at(-1).result.delayedUSD, null)
  }
})

test('a replacement grant cannot cover a final published before it started', () => {
  const { put, run } = setup()
  put('authorized', permission)
  run()
  put('settlements', [final])
  put('authorized', { ...permission, validFrom: '2026-12-23T00:00:00Z' })
  assert.equal(run(day, Date.parse('2026-12-24')).pending, 1)
})

test('group simultaneous settlements for drawdown, include flat opportunities and omit teams or weeks', () => {
  const row = { team: 'BOS', side: 'long', netUSD: -10, delayedStressUSD: -12,
    decisionAt: issuedUtc, publishedAt: final.publishedAt, forecastError: 1, midpointError: 2 }
  const result = analysis.summarize([row, { ...row, team: 'CHI', netUSD: 12 },
    { ...row, team: 'IND', side: 'flat', netUSD: 0 }, { ...row, decisionAt: '2026-12-28T15:00:00Z',
      publishedAt: '2026-12-29T15:00:00Z', netUSD: -6 }])
  assert.equal(result.perOpportunityUSD, -1)
  assert.equal(result.perDirectionalUSD, -4 / 3)
  assert.equal(result.maxSettledDrawdownUSD, 6)
  assert.equal(result.worstWithoutTeamUSD, -16)
  assert.equal(result.worstWithoutWeekUSD, -6)
})

test('historical file replay requires current and historical permission, matching basis and budget', () => {
  const { put, run, read } = setup()
  put('authorized', permission)
  run()
  const { forecast } = read()[0].rows.find(r => r.side)
  const files = { authorized: permission, protocol, forecasts: [forecast], quotes: [quote], basis: [basis],
    settlements: [final], instruments: [instrument], laterQuotes: [later] }
  const replay = (override = {}, at = Date.parse(final.publishedAt)) =>
    analysis.replayFiles(name => ({ ...files, ...override })[name], at)
  assert.equal(replay().analysis.perOpportunityUSD, -1.475)
  assert.equal(replay({ laterQuotes: [] }).analysis.delayedStressUSD, null)
  for (const bad of [{ authorized: null }, { authorized: { ...permission, validFrom: issuedUtc } },
    { basis: [] }, { basis: [{ ...basis, level: 8000 }] }, { basis: [{ ...basis, brokerUSD: 2 }] },
    { protocol: { ...protocol, lossLimitUSD: 1 } }]) assert.throws(() => replay(bad))
  assert.throws(() => replay({}, Date.parse(permission.validUntil)))
})

test('journal cannot follow a file link outside its private folder', () => {
  const { dir, run } = setup()
  const target = join(mkdtempSync(join(tmpdir(), 'courtline-output-')), 'empty')
  writeFileSync(target, '')
  symlinkSync(target, join(dir, 'paper.jsonl'))
  assert.throws(() => run(), /journal/)
  assert.equal(readFileSync(target, 'utf8'), '')
})

test('no projected game change without any included games', () => {
  assert.throws(()=>analysis.reconcile({...basis,gameDates:[],gameOpponents:[]},protocol))
})

test('a scored journal from before the audit retains totals without inventing diagnostics', () => {
  const {dir,run,put,read}=setup()
  put('authorized',permission)
  put('settlements',[final])
  run()
  const at=Date.parse(final.publishedAt),initial=run(day,at)
  const records=read()
  const {publishedAt,forecastError,midpointError,...legacy}=records.at(-1).result
  records.at(-1).result=legacy
  writeFileSync(join(dir,'paper.jsonl'),records.map(r=>JSON.stringify(r)+'\n').join(''))
  const previous=run(day,at)
  assert.equal(previous.netUSD,initial.netUSD)
  assert.equal(previous.analysis,null)
})

test('same-issue monthly schedules must agree and overlapping contracts form one block', () => {
  const {run,read,bases,finals,at}=monthlyPair()
  assert.equal(run().decisions,2)
  const rows=read()[0].rows.filter(r=>r.side)
  const files={authorized:{...permission,validUntil:'2027-02-01T00:00:00Z'},protocol,
    forecasts:rows.map(r=>r.forecast),instruments:rows.map(r=>r.instrument),quotes:rows.map(r=>r.quote),
    settlements:finals,basis:bases}
  const replay=()=>analysis.replayFiles(k=>files[k],at)
  assert.equal(replay().analysis.overlapBlocks,1)
  assert.equal(replay().analysis.worstWithoutBlockUSD,null)
  bases[1].gameOpponents[0]='CHI'
  assert.throws(replay,/schedule/)
})

test('a later decision for another size cannot change the fixing methodology',()=>{
  for(const conflict of [false,true]){
    const {put,run,bases}=monthlyPair()
    const expiry=bases[0].expiry
    put('instruments',[{...instrument,product:'BOSBM',lastTradeAt:expiry}])
    assert.equal(run().decisions,1)
    const next={...day,start:'2026-12-21',through:day.start,issuedUtc:'2026-12-21T15:04:00Z'}
    const id={product:'BOSB',size:'standard',securityId:'456'}
    const receivedAt='2026-12-21T15:04:59Z'
    put('instruments',[{...instrument,...id,lastTradeAt:expiry,receivedAt:'2026-12-21T14:00:00Z'}])
    put('quotes',[{...quote,...id,expiry,quotedAt:receivedAt,receivedAt}])
    put('basis',[{...bases[1],through:day.start,cutoffAt:'2026-12-21T15:01:00Z',
      methodology:conflict?'changed':bases[1].methodology}])
    assert.equal(run(next,now+86400000).decisions,conflict?0:1)
  }
})

// Isolated synthetic depth scenarios. Nothing is written to the journal.
const order = {
  id: 'first', size: 'micro', side: 'long', requested: 5, fair: 100, fee: 0.1, slip: 1,
  marginUSD: 10, stressLossUSD: 5, bids: [[90, 2]], asks: [[94, 1], [96, 2], [98, 4]],
}
const simulate = (...events) => analysis.syntheticPortfolio(protocol, events)

test('walks the book up to the edge limit and settles only filled lots with all costs', () => {
  const result = simulate(order, { id: 'first', settlement: 100 })
  // 98 ties after costs. Net on the first three lots is .4 + .2 + .2.
  assert.equal(result.orders[0].status, 'partial')
  assert.equal(result.orders[0].filled, 3)
  assert.equal(result.orders[0].average, 286 / 3)
  assert.equal(result.orders[0].impactUSD, 0.4)
  assert.equal(result.netUSD, 0.8)
  assert.equal(result.reservedUSD, 0)
  assert.equal(result.synthetic, true)
})

test('shorts take descending bids once and cap size against open risk and capital', () => {
  const short = { ...order, fair: 80, side: 'short', bids: [[90, 2], [88, 1]], stressLossUSD: 15 }
  const next = { ...order, id: 'second', marginUSD: 121 }
  const result = simulate(short, next, { id: short.id, settlement: 89 })
  assert.equal(result.orders[0].filled, 3)
  assert.equal(result.netUSD, -0.5)
  assert.equal(result.orders[1].status, 'rejected')
  assert.equal(simulate({ ...short, requested: 2 }).orders[0].status, 'filled')
  assert.equal(simulate(order).reservedUSD, 45)
})

test('stops entries after drawdown or manual stop but accepts remaining settlements', () => {
  const result = simulate(order, { id: 'first', settlement: -100 }, { ...order, id: 'second' })
  assert.equal(result.halted, true)
  assert.equal(result.maxDrawdownUSD, 59.2)
  assert.equal(result.orders[1].status, 'halted')
  const stopped = simulate(order, { stop: true }, { ...order, id: 'second' }, { id: 'first', settlement: 100 })
  assert.equal(stopped.netUSD, 0.8)
  assert.equal(stopped.halted, true)
})

test('never invents depth or consumes a snapshot twice', () => {
  for (const asks of [[], undefined, [[90, 1]], [[95, 1], [94, 2]], [[94, 0]], [[94, 1.5]]]) {
    assert.throws(() => simulate({ ...order, asks }), /depth/)
  }
  assert.throws(() => simulate(order, order), /duplicate/)
  assert.throws(() => simulate({ id: 'first', settlement: 91 }), /settlement/)
  assert.equal(simulate({ ...order, fair: 96 }).orders[0].status, 'rejected')
})

test('synthetic latency consumes best liquidity first without recycling depth', () => {
  const fills = [0, 100, 300].map(latencyMs =>
    simulate({ ...order, latencyMs, competingPerSecond: 10 }).orders[0].filled)
  assert.deepEqual(fills, [3, 2, 0])
  assert.throws(() => simulate({ ...order, latencyMs: -1 }), /latency/)
})

test('synthetic shared exposure caps gross stress and frees capacity after expiry', () => {
  const shared = { ...order, group: 'game' }
  const plan = { ...protocol, groupLimitUSD: 20 }
  const result = analysis.syntheticPortfolio(plan, [shared,
    { ...shared, id: 'second', side: 'short', fair: 80 },
    { ...shared, id: 'third', group: 'other' },
    { id: shared.id, settlement: 100 }, { ...shared, id: 'fourth' }])
  assert.deepEqual(result.orders.map(o => o.filled), [3, 1, 3, 3])
  assert.throws(() => analysis.syntheticPortfolio(plan, [order]), /group/)
})

test('intraday losses trip a stop even if the final settlement rebounds', () => {
  const marks = [{ id: order.id, level: -100 }]
  const result = simulate(order, { marks }, { ...order, id: 'second' }, { id: order.id, settlement: 100 })
  assert.equal(result.netUSD, 0.8)
  assert.equal(result.maxDrawdownUSD, 59.2)
  assert.equal(result.orders[1].status, 'halted')
  assert.equal(result.openUSD, 0)
  assert.throws(() => simulate(order, { marks: [] }), /marks/)
  assert.throws(() => simulate(order, { marks: [...marks, ...marks] }), /marks/)
})

test('an intraday margin increase can halt new entries without a realized loss', () => {
  const result = simulate(order, { marks: [{ id: order.id, level: 90, marginUSD: 70 }] })
  assert.equal(result.openUSD, -2.2)
  assert.equal(result.netUSD, 0)
  assert.equal(result.equityUSD, 197.8)
  assert.equal(result.maxCallUSD, 12.2)
  assert.equal(result.halted, true)
})
