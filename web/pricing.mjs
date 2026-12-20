// One millionth of a point on a Micro is $0.0000001. Count these units so
// an exact tie cannot become a positive edge through floating-point noise.
const scale = 1_000_000

export function contractCosts({ size, fee, slip }) {
  if (size !== 'micro' && size !== 'standard') throw new RangeError('Choose micro or standard')
  const units = size === 'micro' ? 1 : 100
  for (const cost of [fee, slip]) {
    if (!Number.isFinite(cost) || cost < 0 || Math.round(cost * scale) / scale !== cost) {
      throw new RangeError('Use nonnegative costs with up to six decimals')
    }
  }
  const costs = Math.round(fee * scale) * 10 + Math.round(slip * scale) * units
  if (!Number.isSafeInteger(costs)) throw new RangeError('Costs exceed safe calculation range')
  return { units, costs }
}

// The same fee buys fewer index points on a larger contract.
export function costPoints(inputs) {
  const { units, costs } = contractCosts(inputs)
  return costs / (scale * units)
}

// One hypothetical contract held to financial settlement. Costs are totals per contract.
export function price({ fair, bid, ask, fee, slip, size }) {
  const { units, costs } = contractCosts({ size, fee, slip })
  if (!Number.isSafeInteger(bid) || !Number.isSafeInteger(ask) || bid >= ask) {
    throw new RangeError('Use whole-point quotes with bid below ask')
  }
  if (!Number.isFinite(fair)) throw new RangeError('Enter a finite settlement estimate')
  const perPoint = scale * units
  const value = Math.round(fair * scale) * units
  const buy = value - costs
  const sell = value + costs
  const long = buy - ask * perPoint
  const short = bid * perPoint - sell
  if (![buy, sell, ask * perPoint, bid * perPoint, long, short].every(Number.isSafeInteger)) {
    throw new RangeError('Inputs exceed safe calculation range')
  }
  return {
    long: long / 10_000_000,
    short: short / 10_000_000,
    buyBelow: buy / perPoint,
    sellAbove: sell / perPoint,
  }
}

const date = s => typeof s==='string' && /^\d{4}-\d\d-\d\d$/.test(s) &&
  Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s
const sum = rows => rows.reduce((total,f)=>total+f.change,0)

// An Eastern game date is included only before the date of the 09:00 CT fixing.
// Validate the full issue before selecting games, even for a one-day scenario.
export function schedule(issue, fixing) {
  const limit = Date.parse(issue?.start) + 28*86400000
  if (![issue?.start, issue?.lastRegularGame, fixing].every(date) ||
      fixing<=issue.start || Date.parse(fixing)>limit || fixing>issue.lastRegularGame) {
    throw new RangeError('Choose a fixing within the next 28 days and no later than the last regular-season game')
  }
  if (!Array.isArray(issue.teams) || issue.teams.length!==30 ||
      issue.teams.some(t=>!Array.isArray(t?.[28]?.fixtures))) {
    throw new RangeError('Incomplete team schedule')
  }
  const clubs = new Map(issue.teams.map(t=>[t.code,t['28'].fixtures]))
  if (clubs.size!==30) throw new RangeError('Incomplete team list')
  return issue.teams.map(t=>{
    const { fixtures, games, estimate }=t['28']
    if (fixtures.length!==games || fixtures.some((f,i)=>
      !date(f?.date) || f.date<issue.start || f.date>issue.lastRegularGame || Date.parse(f.date)>=limit ||
      (i>0 && f.date<=fixtures[i-1].date) || !Number.isFinite(f.change) ||
      f.opp===t.code || ![-1,0,1].includes(f.venue) ||
      !clubs.get(f.opp)?.some(g=>g?.date===f.date && g.opp===t.code && g.venue===-f.venue)) ||
      !Number.isFinite(estimate) || Math.abs(sum(fixtures)-estimate)>1e-6) {
      throw new RangeError('Schedule does not match the daily issue')
    }
    const week = fixtures.filter(f=>Date.parse(f.date)<Date.parse(issue.start)+7*86400000)
    if (week.length!==t[7]?.games || !Number.isFinite(t[7].estimate) ||
        Math.abs(sum(week)-t[7].estimate)>1e-6) {
      throw new RangeError('The first week of games does not match the seven-day forecast')
    }
    return { code:t.code, fixtures:fixtures.filter(f=>f.date<fixing) }
  })
}

export function calendar(issue, near, far) {
  if (!date(near) || near<=issue.start || far<=near) {
    throw new RangeError('Choose two successive dates within the regular-season forecast')
  }
  return schedule(issue,far).map(({code,fixtures})=>{
    const early = fixtures.filter(f=>f.date<near)
    const later = fixtures.filter(f=>f.date>=near)
    return { code, early, later, first:sum(early), last:sum(early)+sum(later), extra:sum(later) }
  })
}

// One equal-size pair held to the two respective fixings. Fees cover both legs.
export function spreadPrice({nearBid,nearAsk,farBid,farAsk,fair,fee,slip,size}) {
  if (![nearBid,nearAsk,farBid,farAsk].every(Number.isSafeInteger) ||
      nearBid>=nearAsk || farBid>=farAsk || !(fee>0)) {
    throw new RangeError('Use whole points, bid below ask on both legs and positive combined fees')
  }
  const bid = farBid-nearAsk, ask = farAsk-nearBid
  return { bid, ask, ...price({fair,bid,ask,fee,slip,size}) }
}
