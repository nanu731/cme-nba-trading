import { readFileSync } from 'node:fs'
import { price } from '../web/pricing.mjs'

export const teams = new Set(('ATL BOS BKN CHA CHI CLE DAL DEN DET GSW HOU IND LAC LAL MEM ' +
  'MIA MIL MIN NOP NYK OKC ORL PHI PHX POR SAC SAS TOR UTA WAS').split(' '))
const clock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Chicago', weekday: 'short', day: 'numeric', month: 'numeric',
  hourCycle: 'h23', hour: 'numeric', minute: 'numeric',
})

function check(ok, reason) {
  if (!ok) throw new Error(reason)
}

export function time(value) {
  const ms = Date.parse(value)
  check(typeof value === 'string' && Number.isFinite(ms) &&
    new Date(ms).toISOString() === value.replace(/(T\d\d:\d\d:\d\d)Z$/, '$1.000Z'),
    'Use valid UTC timestamps to seconds or milliseconds')
  return ms
}

function central(ms) {
  return Object.fromEntries(clock.formatToParts(ms).map(({ type, value }) => [type, value]))
}

function maintenance(ms) {
  const { weekday, hour, minute } = central(ms)
  if (weekday === 'Sat') return +hour >= 2 && +hour < 4
  return weekday !== 'Sun' && +hour === 16 && +minute < 2
}

// The product root alone repeats. Include the verified expiry in every join.
function contract({ team, product, size, securityId }, expiry) {
  const expires = time(expiry)
  const { weekday, month, day, hour, minute } = central(expires)
  check(teams.has(team) && typeof product === 'string' && ['micro', 'standard'].includes(size),
    'Invalid team, product or size')
  check(typeof securityId === 'string' && /^[1-9]\d*$/.test(securityId) && +securityId <= 2147483647,
    'Invalid security ID')
  check(+hour === 9 && +minute === 0 && expires % 60000 === 0, 'Expected 09:00 CT expiry')
  if (size === 'micro' && /^[A-Z]{3}[1-5]B$/.test(product)) {
    check(product.startsWith(team) && weekday === 'Tue' && ![7, 8, 9].includes(+month),
      'Invalid weekly product or expiry')
  } else {
    check(product === team + (size === 'micro' ? 'BM' : 'B') && +day <= 7 && !['Sat', 'Sun'].includes(weekday) &&
      ![8, 9, 10].includes(+month), 'Invalid serial product or expiry')
  }
  return product + '/' + expires
}

function index(rows, fields, expiryField = 'expiry') {
  check(Array.isArray(rows) && rows.length, 'Missing records')
  const allowed = ['team', 'product', 'size', expiryField, 'securityId', 'source', ...fields]
  const records = new Map()
  for (const row of rows) {
    check(row && Object.keys(row).length === allowed.length && allowed.every(k => Object.hasOwn(row, k)),
      'Missing or unexpected fields')
    check(typeof row.source === 'string' && row.source.trim(), 'Missing source')
    const key = contract(row, row[expiryField])
    check(!records.has(key), 'Duplicate contract')
    records.set(key, row)
  }
  return records
}

export function definitions(rows) {
  const records = index(rows, ['updatedAt', 'receivedAt', 'activationAt', 'contractMonth'], 'lastTradeAt')
  const ends = new Map()
  const weekly = new Set()
  const monthly = new Map()
  const productMonths = new Set()
  const ordered = [...records.values()].sort((a, b) => time(a.activationAt) - time(b.activationAt))
  for (const d of ordered) {
    const start = time(d.activationAt)
    const end = time(d.lastTradeAt)
    check(start < end && time(d.updatedAt) <= time(d.receivedAt), 'Invalid definition timestamps')
    check(!ends.has(d.securityId) || start > ends.get(d.securityId), 'Security ID overlap')
    ends.set(d.securityId, end)

    const month = d.contractMonth
    check(typeof month === 'string' && /^\d{4}(0[1-6]|1[012])$/.test(month), 'Invalid contract month')
    const productMonth = d.product + '/' + month
    check(!productMonths.has(productMonth), 'Duplicate product and contract month')
    productMonths.add(productMonth)
    const next = Date.UTC(+month.slice(0, 4), +month.slice(4), 1)
    const firstWeek = end >= next && end < next + 7 * 86_400_000
    if (/\dB$/.test(d.product)) {
      // The definition supplies the weekly digit. Never infer one from a Tuesday.
      const sameMonth = d.lastTradeAt.slice(0, 7).replace('-', '') === month
      check(!month.endsWith('06') && (sameMonth || firstWeek), 'Invalid weekly contract month')
      const fixing = d.team + '/' + end
      check(!weekly.has(fixing), 'Duplicate weekly fixing')
      weekly.add(fixing)
    } else {
      check(firstWeek, 'Invalid serial contract month')
      const teamMonth = d.team + '/' + month
      check(!monthly.has(teamMonth) || monthly.get(teamMonth) === end, 'Conflicting monthly termination')
      monthly.set(teamMonth, end)
    }
  }
  return records
}

// Freeze the decision without access to the final settlement.
function decide(f, q, d) {
  const decision = time(f.decisionAt)
  const created = time(f.createdAt)
  const cutoff = time(f.cutoffAt)
  const quoted = time(q.quotedAt)
  const received = time(q.receivedAt)
  const snapshot = time(d.receivedAt)
  check(snapshot <= created && decision - snapshot <= 86_400_000, 'Late or stale definition snapshot')
  check(time(d.activationAt) <= quoted && decision < time(d.lastTradeAt), 'Outside trading window')
  check(cutoff <= created && created < quoted && received >= quoted && received <= decision,
    'Out-of-sequence decision')
  check(decision - cutoff <= 86_400_000 && decision - created <= 3_600_000 &&
    decision - quoted <= 5000, 'Stale inputs')
  check(quoted >= Date.parse('2026-12-15T00:00:00Z') && !maintenance(quoted) && !maintenance(decision) &&
    q.executable === true && [q.bidSize, q.askSize].every(n => Number.isSafeInteger(n) && n >= 1),
    'Need an executable two-sided book outside maintenance')
  check(f.fee > 0, 'Include positive all-in costs')
  const inputs = { size: f.size, bid: q.bid, ask: q.ask, fair: f.fair, fee: f.fee, slip: f.slip }
  const expected = price(inputs)
  const side = expected.long > 0 ? 'long' : expected.short > 0 ? 'short' : 'flat'
  return { inputs, side, expectedUSD: side === 'flat' ? 0 : expected[side] }
}

export function decisionsFor(forecasts, quotes, instruments) {
  const listings = definitions(instruments)
  const models = index(forecasts, ['cutoffAt', 'createdAt', 'decisionAt', 'fair', 'fee', 'slip'])
  const books = index(quotes, ['quotedAt', 'receivedAt', 'executable', 'bid', 'ask', 'bidSize', 'askSize'])
  check(models.size === listings.size, 'Unmatched instrument definitions')
  check(models.size === books.size, 'Unmatched quotes')
  const fairByIssue = new Map()
  return Array.from(models, ([key, f]) => {
    check(listings.get(key)?.securityId === f.securityId, 'Missing matching instrument definition')
    check(books.get(key)?.securityId === f.securityId, 'Missing matching quote')
    // One forecast can be priced against different books and costs at different decision times.
    const issue = [f.team, time(f.expiry), time(f.cutoffAt), time(f.createdAt), f.source].join('/')
    check(!fairByIssue.has(issue) || fairByIssue.get(issue) === f.fair, 'Conflicting fair levels for one forecast issue')
    fairByIssue.set(issue, f.fair)
    return { key, f, ...decide(f, books.get(key), listings.get(key)) }
  })
}

// The contract multiplier changes the dollar amount, never the underlying close.
export function conflictingFinals(rows) {
  const byFixing = Map.groupBy(rows, row => row.team + '/' + time(row.expiry))
  const conflicts = new Set()
  for (const group of byFixing.values()) {
    if (group.some(row => row.level !== group[0].level)) {
      for (const row of group) conflicts.add(row)
    }
  }
  return conflicts
}

export function replay(forecasts, quotes, settlements, instruments, now = Date.now()) {
  const decisions = decisionsFor(forecasts, quotes, instruments)
  const finals = index(settlements, ['publishedAt', 'kind', 'level'])
  check(decisions.length === finals.size, 'Unmatched settlements')
  check(!conflictingFinals(settlements).size, 'Conflicting final levels for one team fixing')
  return decisions.map(({ key, f, inputs, side, expectedUSD }) => {
    const s = finals.get(key)
    check(s?.securityId === f.securityId && s.kind === 'final' &&
      Number.isSafeInteger(Math.round(s.level * 100)) && Math.round(s.level * 100) / 100 === s.level,
      'Need matching final settlement at 0.01-point precision')
    const published = time(s.publishedAt)
    check(time(f.expiry) <= published && published <= now, 'Early or future settlement')
    const net = overrides => side === 'flat' ? 0 : price({ ...inputs, fair: s.level, ...overrides })[side]
    return {
      team: f.team, product: f.product, securityId: f.securityId, expiry: f.expiry, decisionAt: f.decisionAt,
      side, expectedUSD, netUSD: net(), doubleFeeUSD: net({ fee: f.fee * 2 }),
      extraTickUSD: net({ slip: Number((f.slip + 1).toFixed(6)) }),
    }
  })
}

if (import.meta.main) {
  try {
    const read = name => JSON.parse(readFileSync(new URL('../private/' + name + '.json', import.meta.url), 'utf8'))
    const paper = replay(read('forecasts'), read('quotes'), read('settlements'), read('instruments'))
    const entries = paper.filter(r => r.side !== 'flat').length
    console.log(JSON.stringify({ contracts: paper.length, entries, paper }, null, 2))
  } catch (error) {
    // JSON parse messages can include private record contents.
    console.error('No replay results.', error instanceof SyntaxError ? 'Invalid JSON' : error.code || error.message)
    process.exitCode = 1
  }
}
