// Private, append-only paper decisions. No order connection or assumed fill records.
import {
  appendFileSync, closeSync, lstatSync, openSync, readFileSync, realpathSync, unlinkSync,
} from 'node:fs'
import { join, sep } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { schedule } from '../web/pricing.mjs'
import { authorized, conflictingFinals, decisionsFor, definitions, reconcile, replay, summarize, teams, time, withinLimits } from './replay.mjs'

const dayMs = 86400000
const iso = ms => new Date(ms).toISOString()
const date = ms => iso(ms).slice(0, 10)
const id = row => row.product + '/' + time(row.expiry ?? row.lastTradeAt)
const eastern = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' })

function input(dir, name) {
  try {
    return JSON.parse(readFileSync(join(dir, name + '.json'), 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return []
    if (error instanceof SyntaxError) return null
    throw error
  }
}

function grant(dir, now) {
  const auth = input(dir, 'authorized')
  try {
    if (authorized(auth, now)) {
      return { source: auth.source, validFrom: auth.validFrom, validUntil: auth.validUntil, researchAndReplay: true }
    }
  } catch { /* Missing or invalid permission dates fail closed. */ }
  return null
}

function matching(rows, d) {
  if (!Array.isArray(rows)) throw new Error('Invalid input file')
  const found = rows.filter(r => r.product === d.product && time(r.expiry) === time(d.lastTradeAt))
  if (found.length > 1) throw new Error('Ambiguous input')
  return found[0]
}

function forecastFor(day, d, b, now, plan) {
  const { start, through, issuedUtc } = day
  const origin = time(start + 'T00:00:00Z')
  const fixing = d.lastTradeAt.slice(0, 10)
  const { team, size, product, securityId } = d
  const { fee, fair } = reconcile(b, plan)
  if (b.team !== team || b.size !== size || b.securityId !== securityId ||
      b.through !== through || through !== date(origin - dayMs) || b.lastRegularGame !== day.lastRegularGame ||
      eastern.format(now) !== start || eastern.format(time(issuedUtc)) !== start) {
    throw new Error('Unverified starting level or horizon')
  }
  const window = schedule(day, fixing).find(t => t.code === team).fixtures
  if (!isDeepStrictEqual(window.map(f => f.date), b.gameDates) ||
      !isDeepStrictEqual(window.map(f => f.opp), b.gameOpponents) ||
      window.reduce((sum, f) => sum + f.change, 0) !== b.gameChange) {
    throw new Error('Unreconciled fixing schedule')
  }
  return {
    team, size, product, securityId, expiry: d.lastTradeAt, source: start + '/' + issuedUtc,
    createdAt: issuedUtc, cutoffAt: b.cutoffAt, decisionAt: iso(now), fee, slip: b.slip,
    fair,
  }
}

function dailyRows(dir, day, auth, previous, scored, clock) {
  const gaps = reason => Array.from(teams, team => ({ team, quote: null, reason }))
  if (!auth) return gaps('no_entitlement')
  if (!Array.isArray(day.teams) || day.teams.length !== teams.size ||
      !Array.from(teams).every(team => day.teams.some(t => t?.code === team))) return gaps('incomplete_forecast')
  const raw = input(dir, 'instruments')
  if (Array.isArray(raw) && !raw.length) return gaps('no_instrument')
  let listings
  try {
    listings = [...definitions(raw).values()]
  } catch {
    return gaps('invalid_instruments')
  }
  const plan = input(dir, 'protocol')
  if ([...previous.values()].some(r => !isDeepStrictEqual(r.plan, plan))) return gaps('changed_protocol')
  const quotes = input(dir, 'quotes')
  const bases = input(dir, 'basis')
  // The decision clock follows input loading, even when opening a large journal was slow.
  const now = clock()
  if (now >= time(auth.validUntil)) return gaps('no_entitlement')
  const earlier = Array.from(previous.values(), r => r.instrument)
  const rows = Array.from(teams).flatMap(team => {
    const contracts = listings.filter(d => d.team === team)
    if (!contracts.length) return [{ team, quote: null, reason: 'no_instrument' }]
    return contracts.map(d => {
      const skip = reason => ({ team, instrument: d, quote: null, reason })
      if (previous.has(id(d))) return skip('already_decided')
      try {
        // An ID reassignment or changed expiry cannot silently create another position.
        if (earlier.length) definitions([...earlier, d])
        const quote = matching(quotes, d)
        if (!quote) return skip('missing_quote')
        const basis = matching(bases, d)
        if (!basis) return skip('missing_basis')
        if ([basis.cutoffAt, d.receivedAt, quote.quotedAt].some(at => time(at) < time(auth.validFrom))) {
          return skip('outside_entitlement')
        }
        const forecast = forecastFor(day, d, basis, now, plan)
        const [{ side, expectedUSD }] = decisionsFor([forecast], [quote], [d], plan.minimumEdgeUSD)
        return { team, instrument: d, quote, basis, plan, forecast, side, expectedUSD }
      } catch {
        return skip('invalid_inputs')
      }
    })
  })

  // Compare only validated candidates from this issue. Each contract keeps its own book and costs.
  const candidates = Map.groupBy(rows.filter(r => r.side), r => r.team)
  const reviewed = rows.map(r => {
    if (!r.side) return r
    const group = candidates.get(r.team)
    const priorConflict = [...previous.values()].some(other => other.team === r.team &&
      time(other.forecast.expiry) === time(r.forecast.expiry) && other.basis.methodology !== r.basis.methodology)
    if (priorConflict || group.some(other => other.basis.level !== r.basis.level ||
        (time(other.forecast.expiry) === time(r.forecast.expiry) &&
          (other.forecast.fair !== r.forecast.fair || other.basis.methodology !== r.basis.methodology)))) {
      return { team: r.team, instrument: r.instrument, quote: null, reason: 'conflicting_basis' }
    }
    return r
  })
  const next = reviewed.filter(r => r.side && r.side !== 'flat')
  if (!next.length) return reviewed
  const open = [...previous.values()].filter(r => !scored.has(id(r.instrument)))
  if (withinLimits([...open, ...next], plan)) return reviewed
  return reviewed.map(r => next.includes(r)
    ? { team: r.team, instrument: r.instrument, quote: null, reason: 'risk_limit' } : r)
}

function journal(dir, day, clock) {
  const { start } = day
  time(start + 'T00:00:00Z')
  const path = join(dir, 'paper.jsonl')
  const file = lstatSync(path, { throwIfNoEntry: false })
  if (file && (!file.isFile() || file.nlink !== 1)) throw new Error('Use a regular private journal file')
  let lines = ''
  try {
    lines = readFileSync(path, 'utf8')
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  if (lines && !lines.endsWith('\n')) throw new Error('Incomplete paper journal')
  const append = record => appendFileSync(path, JSON.stringify(record) + '\n', { flush: true, mode: 0o600 })
  const previous = new Map()
  const scored = new Map()
  const verifiedFinals = []
  let rows
  for (const line of lines.split('\n').filter(Boolean)) {
    const record = JSON.parse(line)
    if (record.result) {
      scored.set(id(record.result), record.result)
      verifiedFinals.push(record.settlement)
    } else {
      if (record.start === start) rows = record.rows
      for (const r of record.rows) if (r.side) previous.set(id(r.instrument), r)
    }
  }
  const auth = grant(dir, clock())
  if (!rows) {
    rows = dailyRows(dir, day, auth, previous, scored, clock)
    append({ start, issuedUtc: day.issuedUtc ?? null, checkedAt: iso(clock()), auth, rows })
    for (const r of rows) if (r.side) previous.set(id(r.instrument), r)
  }

  // Only after the decision batch is durable may a final be consulted.
  const now = clock()
  if (auth && now < time(auth.validUntil) && previous.size > scored.size) {
    const finals = input(dir, 'settlements')
    const laterQuotes = input(dir, 'laterQuotes')
    const ready = []
    for (const [key, r] of previous) {
      if (scored.has(key) || time(r.forecast.expiry) > now) continue
      let settlement, result
      try {
        settlement = matching(finals, r.instrument)
        if (!r.plan || !settlement || !authorized(auth, time(settlement.publishedAt))) continue
        const later = authorized(auth, time(r.forecast.decisionAt)) ? laterQuotes : []
        result = replay([r.forecast], [r.quote], [settlement], [r.instrument], now, r.plan, later)[0]
        if (result.side !== r.side || result.expectedUSD !== r.expectedUSD) continue
      } catch { continue } // Unverified finals leave the decision pending.
      verifiedFinals.push(settlement)
      ready.push({ key, settlement, result })
    }
    // Check all eligible finals together so file order cannot select a winner.
    const conflicts = conflictingFinals(verifiedFinals)
    for (const { key, settlement, result } of ready) {
      if (conflicts.has(settlement)) continue
      append({ checkedAt: iso(now), auth, settlement, laterQuote: result.laterQuote, result })
      scored.set(key, result)
    }
  }
  const reasons = {}
  const count = side => rows.filter(r => r.side === side).length
  for (const { reason } of rows) if (reason) reasons[reason] = (reasons[reason] || 0) + 1
  const directional = [...scored.values()].filter(r => r.side !== 'flat')
  const decisions = rows.filter(r => r.side).length
  return {
    researchOnly: true, analysis: scored.size === previous.size ? summarize([...scored.values()]) : null,
    start, teams: teams.size, skipped: rows.length - decisions, reasons, decisions,
    long: count('long'), short: count('short'), flat: count('flat'),
    pending: previous.size - scored.size, scored: scored.size,
    netUSD: directional.length ? directional.reduce((sum, r) => sum + Math.round(r.netUSD * 1e7), 0) / 1e7 : null,
  }
}

function privateDirectory(dataDir) {
  const dir = realpathSync(dataDir)
  const root = realpathSync(join(import.meta.dirname, '..'))
  if ((dir + sep).startsWith(root + sep) && !(dir + sep).startsWith(join(root, 'private') + sep)) {
    throw new Error('Use a private journal directory')
  }
  return dir
}

export function paper(dataDir, day, now) {
  const dir = privateDirectory(dataDir)
  const lock = join(dir, 'paper.lock')
  const fd = openSync(lock, 'wx', 0o600)
  try {
    return journal(dir, day, () => now ?? Date.now())
  } finally {
    closeSync(fd)
    unlinkSync(lock)
  }
}

if (import.meta.main) {
  try {
    const [dir, path] = process.argv.slice(2)
    const day = JSON.parse(readFileSync(path, 'utf8'))
    console.log(JSON.stringify(paper(dir, day)))
  } catch (error) {
    console.error('Paper journal failed.', error instanceof SyntaxError ? 'Invalid JSON' : error.code || error.message)
    process.exitCode = 1
  }
}

// One synthetic instruction per contract and expiry. Never used by the daily job.
function instruction({ product, expiry, securityId, side, quantity, limit }) {
  const end = time(expiry)
  if (typeof product !== 'string' || !teams.has(product.slice(0, 3)) ||
      !/^[A-Z]{3}(BM?|[1-5]B)$/.test(product) ||
      typeof securityId !== 'string' || !/^[1-9]\d*$/.test(securityId) ||
      !['long', 'short'].includes(side) || !Number.isSafeInteger(quantity) ||
      quantity < 1 || !Number.isSafeInteger(limit)) throw new Error('Invalid paper instruction')
  return Object.freeze({ key: product + '/' + end, product, expiry: iso(end), securityId, side, quantity, limit })
}

function receipt(order, result) {
  const { key, status, filled } = result
  if (key !== order.key || !Number.isSafeInteger(filled) || filled < 0 || filled > order.quantity ||
      !['filled', 'cancelled', 'rejected'].includes(status) ||
      (status === 'filled') !== (filled === order.quantity) ||
      (status === 'rejected' && filled !== 0)) throw new Error('Unreconciled paper receipt')
  return { key, status, filled }
}

export async function paperExecution(dataDir, request, simulator) {
  if (simulator?.mode !== 'synthetic' || typeof simulator.submit !== 'function' ||
      typeof simulator.lookup !== 'function') throw new Error('Synthetic adapter required')
  const order = instruction(request)
  const dir = privateDirectory(dataDir)
  const path = join(dir, 'synthetic-execution.jsonl')
  const lock = join(dir, 'synthetic-execution.lock')
  const fd = openSync(lock, 'wx', 0o600)
  try {
    const file = lstatSync(path, { throwIfNoEntry: false })
    if (file && (!file.isFile() || file.nlink !== 1)) throw new Error('Invalid execution journal')
    const lines = file ? readFileSync(path, 'utf8') : ''
    if (lines && !lines.endsWith('\n')) throw new Error('Incomplete execution journal')
    const history = new Map()
    let pending
    for (const line of lines.split('\n').slice(0, -1)) {
      const row = JSON.parse(line)
      if (pending) {
        history.get(pending.key).result = receipt(pending, row)
        pending = null
      } else {
        pending = instruction(row)
        if (!isDeepStrictEqual(row, pending) || history.has(pending.key)) throw new Error('Invalid execution history')
        history.set(pending.key, { order: pending })
      }
    }
    const previous = history.get(order.key)
    if (previous && !isDeepStrictEqual(previous.order, order)) throw new Error('Conflicting paper instruction')
    if (pending && !previous) throw new Error('Resolve pending instruction ' + pending.key)
    if (previous?.result) return previous.result
    const append = row => appendFileSync(path, JSON.stringify(row) + '\n', { flush: true, mode: 0o600 })
    // Persist before dispatch. Even an ambiguous timeout must never cause a second submit.
    if (!previous) append(order)
    const result = previous ? await simulator.lookup(order.key) : await simulator.submit(order)
    if (result == null) return { key: order.key, status: 'unknown', filled: null }
    const terminal = receipt(order, result)
    append(terminal)
    return terminal
  } finally {
    closeSync(fd)
    unlinkSync(lock)
  }
}
