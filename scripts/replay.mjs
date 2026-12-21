import { readFileSync } from 'node:fs'
import { contractCosts, price } from '../web/pricing.mjs'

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
function decide(f, q, d, minimumEdgeUSD) {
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
  const side = expected.long > minimumEdgeUSD ? 'long' : expected.short > minimumEdgeUSD ? 'short' : 'flat'
  return { inputs, side, expectedUSD: side === 'flat' ? 0 : expected[side] }
}

export function decisionsFor(forecasts, quotes, instruments, minimumEdgeUSD = 0) {
  check(Number.isFinite(minimumEdgeUSD) && minimumEdgeUSD >= 0, 'Invalid threshold')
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
    return { key, f, ...decide(f, books.get(key), listings.get(key), minimumEdgeUSD) }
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

const reference = value => typeof value === 'string' && value.trim()
const date = value => typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(time(value + 'T00:00:00Z'))
const money = n => Number.isFinite(n) && n >= 0 && Number.isSafeInteger(Math.round(n * 1e6)) && Math.round(n * 1e6) / 1e6 === n

export function authorized(auth, now) {
  return auth?.researchAndReplay === true && reference(auth.source) &&
    time(auth.validFrom) <= now && now < time(auth.validUntil)
}

function validatePlan(plan, cutoff) {
  check(reference(plan?.source) && time(plan.frozenAt) < time(cutoff) &&
    money(plan.minimumEdgeUSD) && Number.isSafeInteger(plan.delayMs) && plan.delayMs > 0 &&
    money(plan.capitalUSD) && money(plan.lossLimitUSD) && plan.lossLimitUSD > 0 &&
    plan.capitalUSD >= plan.lossLimitUSD, 'Invalid or retrospective plan')
}

const basisFields = ['verified', 'through', 'cutoffAt', 'level', 'otherChange', 'gameDates', 'gameChange',
  'gameOpponents', 'lastRegularGame', 'officialSource', 'scheduleSource', 'newsSource', 'calendarSource',
  'costSource', 'marginSource', 'methodology', 'methodologyFrom', 'methodologyThrough', 'marginUSD',
  'stressLossUSD', 'entryUSD', 'brokerUSD', 'settlementUSD', 'otherUSD', 'slip']

export function reconcile(b, plan) {
  index([b], basisFields)
  validatePlan(plan, b.cutoffAt)
  const fixing = b.expiry.slice(0, 10)
  check(b.verified === true && [b.officialSource, b.scheduleSource, b.newsSource, b.calendarSource,
    b.costSource, b.marginSource, b.methodology].every(reference), 'Missing reconciliation evidence')
  check([b.methodologyFrom, b.methodologyThrough, b.lastRegularGame, b.through].every(date) &&
    b.methodologyFrom <= fixing && fixing <= b.methodologyThrough &&
    (fixing < '2026-12-31' || b.methodologyFrom >= '2026-12-31'), 'Unreconciled methodology')
  check(fixing <= b.lastRegularGame && fixing > b.through && Date.parse(fixing) - Date.parse(b.through) <= 29 * 86400000 &&
    Array.isArray(b.gameDates) && Array.isArray(b.gameOpponents) && b.gameDates.length === b.gameOpponents.length &&
    b.gameDates.every((d, i) => date(d) && d > (b.gameDates[i-1] ?? b.through) && d < fixing &&
      teams.has(b.gameOpponents[i]) && b.gameOpponents[i] !== b.team), 'Invalid fixture window')
  check(Number.isSafeInteger(Math.round(b.level * 100)) && Math.round(b.level * 100) / 100 === b.level &&
    Number.isFinite(b.otherChange) && Number.isFinite(b.gameChange) &&
    (b.gameDates.length || b.gameChange === 0), 'Invalid starting level or changes')
  const fees = [b.entryUSD, b.brokerUSD, b.settlementUSD, b.otherUSD]
  check(fees.every(money) && [b.stressLossUSD, b.marginUSD].every(n => money(n) && n > 0), 'Incomplete risk or costs')
  const fee = fees.reduce((sum, x) => sum + Math.round(x * 1e6), 0) / 1e6
  return { fee, fair: b.level + b.otherChange + b.gameChange }
}

// Reserve full margin plus the supplied adverse loss, without credit for offsets.
export function withinLimits(rows, plan) {
  let losses = 0, margin = 0
  for (const { basis, side } of rows) if (side !== 'flat') {
    losses += Math.round(basis.stressLossUSD * 1e6)
    margin += Math.round(basis.marginUSD * 1e6)
  }
  return losses <= Math.round(plan.lossLimitUSD * 1e6) && losses + margin <= Math.round(plan.capitalUSD * 1e6)
}

// A later book can only reprice the frozen side. Never search for a better snapshot.
function delayedBook(rows, key, f, plan) {
  try {
    const at = time(f.decisionAt) + plan.delayMs
    const candidates = rows.filter(r => r.product === f.product && time(r.expiry) === time(f.expiry))
    const book = index(candidates, ['quotedAt', 'receivedAt', 'executable', 'bid', 'ask', 'bidSize', 'askSize']).get(key)
    const quoted = time(book.quotedAt), received = time(book.receivedAt)
    check(book.securityId === f.securityId && book.executable === true &&
      [book.bidSize, book.askSize].every(n => Number.isSafeInteger(n) && n > 0) &&
      time(f.decisionAt) < quoted && quoted <= received && received <= at && at - quoted <= 5000 &&
      at < time(f.expiry) && !maintenance(quoted) && !maintenance(at), 'Missing delayed observation')
    return book
  } catch { return null }
}

// Arithmetic only. File-based callers must separately verify permission and reconcile the basis.
export function replay(forecasts, quotes, settlements, instruments, now = Date.now(), plan, laterQuotes = []) {
  const decisions = decisionsFor(forecasts, quotes, instruments, plan?.minimumEdgeUSD)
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
    const stress = { fee: f.fee * 2, slip: Number((f.slip + 1).toFixed(6)) }
    let laterQuote = plan ? delayedBook(laterQuotes, key, f, plan) : null
    let delayedUSD = null, delayedStressUSD = null
    if (laterQuote) {
      const { bid, ask } = laterQuote
      try {
        price({ ...inputs, bid, ask, fair: s.level, ...stress })
        delayedUSD = net({ bid, ask })
        delayedStressUSD = net({ bid, ask, ...stress })
      } catch { laterQuote = null }
    }
    return {
      researchOnly: true, publishedAt: s.publishedAt, delayedUSD, delayedStressUSD, laterQuote,
      forecastError: Math.abs(f.fair - s.level), midpointError: Math.abs((inputs.bid + inputs.ask) / 2 - s.level),
      team: f.team, product: f.product, securityId: f.securityId, expiry: f.expiry, decisionAt: f.decisionAt,
      side, expectedUSD, netUSD: net(), doubleFeeUSD: net({ fee: f.fee * 2 }),
      extraTickUSD: net({ slip: Number((f.slip + 1).toFixed(6)) }),
    }
  })
}

export function summarize(rows) {
  if (!rows.length || rows.some(r => !r.publishedAt ||
    ![r.forecastError, r.midpointError].every(Number.isFinite))) return null
  const directional = rows.filter(r => r.side !== 'flat')
  const total = (group, field = 'netUSD') => group.reduce((s, r) => s + Math.round(r[field] * 1e7), 0)
  const net = total(rows)
  const worstOmission = key => {
    const groups = Map.groupBy(rows, key)
    if (groups.size < 2) return null
    return (net - Math.max(...Array.from(groups.values(), group => total(group)))) / 1e7
  }
  let cumulative = 0, peak = 0, drawdown = 0
  // Group chains of overlapping decisions, including common game and fixing risks.
  const blocks = new Map()
  let end = -Infinity, block = 0
  for (const r of [...rows].sort((a, b) => time(a.decisionAt) - time(b.decisionAt))) {
    if (time(r.decisionAt) > end) block++
    end = Math.max(end, time(r.publishedAt))
    blocks.set(r, block)
  }
  const releases = Map.groupBy(rows, r => time(r.publishedAt))
  for (const at of [...releases.keys()].sort((a, b) => a - b)) {
    cumulative += total(releases.get(at))
    peak = Math.max(peak, cumulative)
    drawdown = Math.max(drawdown, peak - cumulative)
  }
  const delayed = directional.filter(r => Number.isFinite(r.delayedStressUSD))
  return {
    opportunities: rows.length, directional: directional.length, delayed: delayed.length, noTradeUSD: 0,
    perOpportunityUSD: net / 1e7 / rows.length,
    perDirectionalUSD: directional.length ? net / 1e7 / directional.length : null,
    delayedStressUSD: delayed.length && delayed.length === directional.length ? total(delayed, 'delayedStressUSD') / 1e7 : null,
    forecastMAE: rows.reduce((s, r) => s + r.forecastError, 0) / rows.length,
    midpointMAE: rows.reduce((s, r) => s + r.midpointError, 0) / rows.length,
    maxSettledDrawdownUSD: drawdown / 1e7,
    overlapBlocks: block, worstWithoutBlockUSD: worstOmission(r => blocks.get(r)),
    worstWithoutTeamUSD: worstOmission(r => r.team),
    worstWithoutWeekUSD: worstOmission(r => Math.floor((time(r.decisionAt) + 3 * 86400000) / (7 * 86400000))),
  }
}

export function replayFiles(read, now = Date.now()) {
  const auth = read('authorized')
  check(authorized(auth, now), 'Missing replay permission')
  const plan = read('protocol')
  const forecasts = read('forecasts'), instruments = read('instruments'), quotes = read('quotes')
  const decisions = decisionsFor(forecasts, quotes, instruments, plan?.minimumEdgeUSD)
  const bases = index(read('basis'), basisFields)
  check(bases.size === decisions.length && instruments.every(d => authorized(auth, time(d.receivedAt))),
    'Unmatched basis or unauthorized instrument')
  const levels = new Map(), methods = new Map(), schedules = new Map()
  const eastern = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' })
  const exposure = decisions.map(({ key, f, side }) => {
    const basis = bases.get(key)
    check(basis?.securityId === f.securityId && authorized(auth, time(f.cutoffAt)) &&
      time(basis.cutoffAt) === time(f.cutoffAt), 'Unmatched or unauthorized basis')
    const { fee, fair } = reconcile(basis, plan)
    const start = new Date(Date.parse(basis.through) + 86400000).toISOString().slice(0, 10)
    check(fee === f.fee && fair === f.fair && basis.slip === f.slip && start < f.expiry.slice(0, 10) &&
      eastern.format(time(f.createdAt)) === start && eastern.format(time(f.decisionAt)) === start,
      'Inconsistent forecast')
    const issue = f.team + '/' + start
    const fixing = f.team + '/' + time(f.expiry)
    check((!levels.has(issue) || levels.get(issue) === basis.level) &&
      (!methods.has(fixing) || methods.get(fixing) === basis.methodology), 'Conflicting basis')
    const seal = JSON.stringify([fixing, time(f.cutoffAt), time(f.createdAt), f.source])
    const games = JSON.stringify([basis.gameDates, basis.gameOpponents])
    check(!schedules.has(seal) || schedules.get(seal) === games, 'Conflicting issue schedule')
    schedules.set(seal, games)
    levels.set(issue, basis.level)
    methods.set(fixing, basis.methodology)
    return { basis, side }
  })
  check(withinLimits(exposure, plan), 'Batch exceeds risk limits')
  let later = []
  try { later = read('laterQuotes') } catch (error) { if (error.code !== 'ENOENT') throw error }
  const paper = replay(forecasts, quotes, read('settlements'), instruments, now, plan, later)
  const analysis = summarize(paper)
  return { researchOnly: true, contracts: paper.length, entries: analysis.directional, analysis, paper }
}

if (import.meta.main) {
  try {
    const read = name => JSON.parse(readFileSync(new URL('../private/' + name + '.json', import.meta.url), 'utf8'))
    console.log(JSON.stringify(replayFiles(read), null, 2))
  } catch (error) {
    // JSON parse messages can include private record contents.
    console.error('No replay results.', error instanceof SyntaxError ? 'Invalid JSON' : error.code || error.message)
    process.exitCode = 1
  }
}

// Synthetic fixtures only. Never called by the journal, private CLI or cloud job.
// Each entry event supplies one independent arrival snapshot, best price first.
function ladder(rows, direction) {
  check(Array.isArray(rows) && rows.length > 0, 'Missing depth')
  let last
  for (const row of rows) {
    check(Array.isArray(row) && row.length === 2 && Number.isSafeInteger(row[0]) &&
      Number.isSafeInteger(row[1]) && row[1] > 0 &&
      (last === undefined || direction * (row[0] - last) > 0), 'Invalid depth')
    last = row[0]
  }
}

// Integer tenths of a microdollar, matching price(). Fail closed on overflow.
function exact(n) {
  check(Number.isSafeInteger(n), 'Unsafe synthetic portfolio amount')
  return n
}

const units = usd => exact(Math.round(usd * 1e7))

export function syntheticPortfolio(plan, events) {
  check([plan.capitalUSD, plan.lossLimitUSD, plan.minimumEdgeUSD].every(money) &&
    plan.capitalUSD >= plan.lossLimitUSD && plan.lossLimitUSD > 0, 'Invalid scenario limits')
  const capital = units(plan.capitalUSD), limit = units(plan.lossLimitUSD)
  const open = new Map(), seen = new Set(), orders = []
  let net = 0, peak = 0, drawdown = 0, margin = 0, risk = 0, halted = false
  const grouped = Object.hasOwn(plan, 'groupLimitUSD')
  if (grouped) check(money(plan.groupLimitUSD) && plan.groupLimitUSD > 0, 'Invalid group limit')
  let unrealized = 0, maxCall = 0
  function mark(position, level) {
    check(position && Number.isSafeInteger(Math.round(level * 100)) &&
      Math.round(level * 100) / 100 === level, 'Invalid scenario mark or settlement')
    let total = 0
    for (const { inputs, quantity } of position.lots) {
      const pnl = price({ ...inputs, fair: level })[position.side]
      total = exact(total + exact(units(pnl) * quantity))
    }
    return total
  }
  function revalue() {
    unrealized = 0
    margin = 0
    for (const p of open.values()) {
      unrealized = exact(unrealized + p.pnl)
      margin = exact(margin + p.margin)
    }
    const value = exact(net + unrealized)
    peak = Math.max(peak, value)
    drawdown = Math.max(drawdown, exact(peak - value))
    maxCall = Math.max(maxCall, exact(margin - exact(capital + value)))
    if (drawdown >= limit || maxCall > 0) halted = true
  }
  for (const event of events) {
    if (event.stop === true) {
      halted = true
      continue
    }
    if (Object.hasOwn(event, 'marks')) {
      const { marks } = event
      check(Array.isArray(marks) && marks.length === open.size &&
        new Set(marks.map(m => m.id)).size === marks.length, 'Incomplete scenario marks')
      for (const m of marks) {
        const p = open.get(m.id)
        const pnl = mark(p, m.level)
        p.pnl = pnl
        if (Object.hasOwn(m, 'marginUSD')) {
          check(money(m.marginUSD) && m.marginUSD > 0, 'Invalid margin update')
          p.margin = exact(units(m.marginUSD) * p.filled)
        }
      }
      revalue()
      continue
    }
    const { id, settlement } = event
    check(reference(id), 'Missing scenario ID')
    if (Object.hasOwn(event, 'settlement')) {
      const position = open.get(id)
      net = exact(net + mark(position, settlement))
      open.delete(id)
      risk -= position.risk
      revalue()
      continue
    }
    check(!seen.has(id), 'Unexpected duplicate scenario ID')
    seen.add(id)
    const { side, bids, asks, requested, marginUSD, stressLossUSD, size, fee, slip, fair } = event
    check(['long', 'short'].includes(side) && Number.isSafeInteger(requested) && requested > 0 &&
      [marginUSD, stressLossUSD, fee].every(x => money(x) && x > 0), 'Invalid synthetic order')
    ladder(bids, -1)
    ladder(asks, 1)
    check(bids[0][0] < asks[0][0], 'Crossed depth')
    const loss = units(stressLossUSD), deposit = units(marginUSD)
    const { group, latencyMs = 0, competingPerSecond = 0 } = event
    check([latencyMs, competingPerSecond].every(n => Number.isSafeInteger(n) && n >= 0), 'Invalid latency scenario')
    let ahead = Math.floor(exact(latencyMs * competingPerSecond) / 1000)
    const current = exact(net + unrealized)
    const budget = exact(capital + Math.min(0, current) - margin - risk)
    let room = exact(limit - (peak - current) - risk)
    if (grouped) {
      check(reference(group) && group.trim() === group, 'Missing scenario group')
      let remaining = units(plan.groupLimitUSD)
      for (const p of open.values()) if (p.group === group) remaining -= p.risk
      room = Math.min(room, remaining)
    }
    const cap = halted ? 0 : Math.max(0, Math.min(requested,
      Math.floor(budget / exact(deposit + loss)), Math.floor(room / loss)))
    const buy = side === 'long', book = buy ? asks : bids
    const lots = []
    let filled = 0, value = 0
    for (const [level, available] of book) {
      const inputs = { size, fee, slip, fair, bid: buy ? bids[0][0] : level, ask: buy ? level : asks[0][0] }
      if (price(inputs)[side] <= plan.minimumEdgeUSD || filled === cap) break
      const taken = Math.min(ahead, available)
      ahead -= taken
      if (taken === available) continue
      const quantity = Math.min(cap - filled, available - taken)
      lots.push({ inputs, quantity })
      filled += quantity
      value = exact(value + exact(quantity * level))
    }
    const impact = Math.abs(exact(value - exact(filled * book[0][0])))
    const status = halted ? 'halted' : !filled ? 'rejected' : filled === requested ? 'filled' : 'partial'
    orders.push({ id, status, requested, filled, average: filled ? value / filled : null,
      impactUSD: exact(impact * contractCosts({ size, fee, slip }).units) / 10 })
    if (filled) {
      const position = { lots, side, group, filled, pnl: 0, risk: exact(loss * filled), margin: exact(deposit * filled) }
      risk = exact(risk + position.risk)
      margin = exact(margin + position.margin)
      check(risk <= limit - (peak - current) && margin + risk <= capital + Math.min(0, current), 'Unsafe scenario reservation')
      open.set(id, position)
    }
  }
  return { synthetic: true, orders, halted, netUSD: net / 1e7, maxDrawdownUSD: drawdown / 1e7,
    openUSD: unrealized / 1e7, equityUSD: exact(capital + net + unrealized) / 1e7, maxCallUSD: maxCall / 1e7,
    open: open.size, reservedUSD: exact(margin + risk) / 1e7 }
}
