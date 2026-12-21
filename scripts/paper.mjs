// Private, append-only paper decisions. No order connection or assumed fill records.
import {
  appendFileSync, closeSync, openSync, readFileSync, realpathSync, unlinkSync,
} from 'node:fs'
import { join, sep } from 'node:path'
import { conflictingFinals, decisionsFor, definitions, replay, teams, time } from './replay.mjs'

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
    if (auth?.researchAndReplay === true && typeof auth.source === 'string' && auth.source.trim()
        && time(auth.validFrom) <= now && now < time(auth.validUntil)) {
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

function forecastFor(day, d, b, now) {
  const { start, through, issuedUtc } = day
  const origin = time(start + 'T00:00:00Z')
  const end = date(origin + 28 * dayMs)
  const fixing = d.lastTradeAt.slice(0, 10) // 09:00 Chicago has the same UTC calendar date.
  const { team, size, product, securityId } = d
  if (b.team !== team || b.size !== size || b.securityId !== securityId || b.verified !== true ||
      typeof b.source !== 'string' || !b.source.trim() || !Number.isFinite(b.level) ||
      !Number.isFinite(b.otherChange) || b.through !== through || through !== date(origin - dayMs) ||
      eastern.format(now) !== start || eastern.format(time(issuedUtc)) !== start ||
      fixing <= start || fixing > end || (day.lastRegularGame && fixing > day.lastRegularGame)) {
    throw new Error('Unverified starting level or horizon')
  }

  const { fixtures, games } = day.teams.find(t => t.code === team)['28']
  if (!Array.isArray(fixtures) || (games !== undefined && games !== fixtures.length) || fixtures.some((f, i) =>
    date(time(f.date + 'T00:00:00Z')) !== f.date || f.date < start || f.date >= end ||
    (i && f.date <= fixtures[i - 1].date) || !Number.isFinite(f.change))) throw new Error('Invalid fixtures')
  const window = fixtures.filter(f => f.date < fixing)
  if (JSON.stringify(window.map(f => f.date)) !== JSON.stringify(b.gameDates)) {
    throw new Error('Unreconciled fixing schedule')
  }
  const fees = [b.entryUSD, b.brokerUSD, b.settlementUSD, b.otherUSD]
  if (fees.some(x => !Number.isFinite(x) || x < 0 || Math.round(x * 1e6) / 1e6 !== x)) {
    throw new Error('Incomplete fee schedule')
  }
  const fee = fees.reduce((sum, x) => sum + Math.round(x * 1e6), 0) / 1e6
  return {
    team, size, product, securityId, expiry: d.lastTradeAt, source: start + '/' + issuedUtc,
    createdAt: issuedUtc, cutoffAt: b.cutoffAt, decisionAt: iso(now), fee, slip: b.slip,
    fair: b.level + b.otherChange + window.reduce((sum, f) => sum + f.change, 0),
  }
}

function dailyRows(dir, day, auth, previous, clock) {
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
        const forecast = forecastFor(day, d, basis, now)
        const [{ side, expectedUSD }] = decisionsFor([forecast], [quote], [d])
        return { team, instrument: d, quote, basis, forecast, side, expectedUSD }
      } catch {
        return skip('invalid_inputs')
      }
    })
  })

  // Compare only validated candidates from this issue. Each contract keeps its own book and costs.
  const fixing = r => r.team + '/' + time(r.forecast.expiry)
  const candidates = Map.groupBy(rows.filter(r => r.side), fixing)
  return rows.map(r => {
    if (!r.side) return r
    const group = candidates.get(fixing(r))
    if (group.some(other => other.basis.level !== r.basis.level || other.forecast.fair !== r.forecast.fair)) {
      return { team: r.team, instrument: r.instrument, quote: null, reason: 'conflicting_basis' }
    }
    return r
  })
}

function journal(dir, day, clock) {
  const { start } = day
  time(start + 'T00:00:00Z')
  const path = join(dir, 'paper.jsonl')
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
    rows = dailyRows(dir, day, auth, previous, clock)
    append({ start, issuedUtc: day.issuedUtc ?? null, checkedAt: iso(clock()), auth, rows })
    for (const r of rows) if (r.side) previous.set(id(r.instrument), r)
  }

  // Only after the decision batch is durable may a final be consulted.
  const now = clock()
  if (auth && now < time(auth.validUntil) && previous.size > scored.size) {
    const finals = input(dir, 'settlements')
    const ready = []
    for (const [key, r] of previous) {
      if (scored.has(key) || time(r.forecast.expiry) > now) continue
      let settlement, result
      try {
        settlement = matching(finals, r.instrument)
        if (!settlement) continue
        result = replay([r.forecast], [r.quote], [settlement], [r.instrument], now)[0]
      } catch { continue } // Unverified finals leave the decision pending.
      verifiedFinals.push(settlement)
      ready.push({ key, settlement, result })
    }
    // Check all eligible finals together so file order cannot select a winner.
    const conflicts = conflictingFinals(verifiedFinals)
    for (const { key, settlement, result } of ready) {
      if (conflicts.has(settlement)) continue
      append({ checkedAt: iso(now), auth, settlement, result })
      scored.set(key, result)
    }
  }
  const reasons = {}
  const count = side => rows.filter(r => r.side === side).length
  for (const { reason } of rows) if (reason) reasons[reason] = (reasons[reason] || 0) + 1
  const directional = [...scored.values()].filter(r => r.side !== 'flat')
  const decisions = rows.filter(r => r.side).length
  return {
    start, teams: teams.size, skipped: rows.length - decisions, reasons, decisions,
    long: count('long'), short: count('short'), flat: count('flat'),
    pending: previous.size - scored.size, scored: scored.size,
    netUSD: directional.length ? directional.reduce((sum, r) => sum + Math.round(r.netUSD * 1e7), 0) / 1e7 : null,
  }
}

export function paper(dataDir, day, now) {
  const dir = realpathSync(dataDir)
  const root = realpathSync(join(import.meta.dirname, '..'))
  if ((dir + sep).startsWith(root + sep) && !(dir + sep).startsWith(join(root, 'private') + sep)) {
    throw new Error('Use a private journal directory')
  }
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
