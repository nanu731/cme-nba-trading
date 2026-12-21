import { names } from './logos.mjs'
import { contractCosts, costPoints, price, schedule } from './pricing.mjs'
import { ranges } from './ranges.mjs'

const sum = fixtures => fixtures.reduce((total,f)=>total+f.change,0)

export function project(issue, close, fixing) {
  const teams = schedule(issue,fixing)
  if (close?.date!==issue.through || !Array.isArray(close?.rows) || close.rows.length!==30 ||
      close.rows.some(r=>!Object.hasOwn(names,r?.code) ||
        ![r.regular,r.cup,r.estimate].every(Number.isSafeInteger) || r.estimate!==7500+r.regular+r.cup)) {
    throw new RangeError('Use all 30 checked index estimates from the day before this forecast')
  }
  const levels = new Map(close.rows.map(r=>[r.code,r.estimate]))
  return teams.map(({code,fixtures})=>{
    if (!levels.has(code)) throw new RangeError('The index checks and forecast must cover the same 30 teams')
    const base = levels.get(code), change = sum(fixtures)
    return { code, base, games:fixtures.length, change, fair:base+change, fixtures }
  }).sort((a,b)=>names[a.code].localeCompare(names[b.code]))
}

function evaluate(row, costs, quote) {
  const { bid='', ask='' } = quote ?? {}
  if (bid==='' && ask==='') return { ...row, error:'' }
  if (bid==='' || ask==='') return { ...row, error:'Enter both bid and ask' }
  if (![bid,ask].every(s=>typeof s==='string' && /^[+-]?\d+$/.test(s))) {
    return { ...row, error:'Use whole points for bid and ask' }
  }
  const inputs = { ...costs, bid:Number(bid), ask:Number(ask) }
  try {
    const net = price({ ...inputs, fair:row.fair })
    const best = Math.max(net.long,net.short)
    const side = best<=0 ? 'pass' : net.long>0 ? 'long' : 'short'
    let driver = null
    for (const f of row.fixtures) {
      const current = driver?.change ?? 0
      if ((side==='long' && f.change>current) || (side==='short' && f.change<current)) driver = f
    }
    // Keep the original side and costs when zeroing out its most favorable game.
    const stress = driver ? price({ ...inputs, fair:row.base+sum(row.fixtures.filter(f=>f!==driver)) })[side] : null
    const cost = costPoints(inputs)
    const hurdles = row.games ? {
      long:(inputs.ask-row.base+cost)/row.games,
      short:(inputs.bid-row.base-cost)/row.games,
    } : null
    const band = ranges[row.games]
    const tails = band ? {
      low:price({ ...inputs, fair:row.fair+band.low }),
      high:price({ ...inputs, fair:row.fair+band.high }),
    } : null
    // Subtract only the extra cost in price()'s ten-millionths of a dollar.
    const { costs:charge, units } = contractCosts(inputs)
    const after = extra => best>0 ? (Math.round(best*10_000_000)-extra)/10_000_000 : null
    return { ...row, ...net, best, side, driver, stress, hurdles, tails,
      doubleCosts:after(charge), worsePrice:after(units*1_000_000) }
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
    return { ...row, error:error.message }
  }
}

export function concentration(rows) {
  const positive = rows.filter(r=>r.best>0)
  const shorts = new Set(positive.filter(r=>r.side==='short').map(r=>r.code))
  const linked = new Set()
  let games = 0
  // Each fixture appears twice in the schedule. Count it from the long side only.
  for (const r of positive) {
    if (r.side!=='long') continue
    for (const f of r.fixtures) {
      if (!shorts.has(f.opp)) continue
      linked.add(r.code)
      linked.add(f.opp)
      games++
    }
  }
  return { positive:positive.length, linked:linked.size, games }
}

export function feeWarning({ size, fee }) {
  // Filed nonmember example in audit.html#cost, excluding slippage.
  const example = size==='micro' ? 0.20 : 7
  return Number(fee)<example ? example : null
}

export function staleEntries(ranked, quotes, now) {
  return ranked.filter(r=>Object.values(quotes[r.code].times).some(time=>now-time>5000)).length
}

export function scan(issue, close, fixing, settings, quotes, order='best') {
  const { size, fee, slip } = settings ?? {}
  if (![fee,slip].every(s=>typeof s==='string' && /^(?:\d+|\d*\.\d{1,6})$/.test(s))) {
    throw new RangeError('Enter fees and slippage as zero or positive numbers with up to six decimals')
  }
  const costs = { size, fee:Number(fee), slip:Number(slip) }
  contractCosts(costs)
  if (!['best','long','short'].includes(order)) throw new RangeError('Choose best, long or short')
  const ranked = [], unranked = []
  for (const team of project(issue,close,fixing)) {
    const row = evaluate(team,costs,quotes?.[team.code])
    if ('error' in row) unranked.push(row)
    else ranked.push(row)
  }
  // Stable sorting preserves team name order within shared ranks.
  ranked.sort((a,b)=>b[order]-a[order])
  ranked.forEach((row,i)=>{
    row.rank = i && row[order]===ranked[i-1][order] ? ranked[i-1].rank : i+1
  })
  return ranked.concat(unranked)
}
