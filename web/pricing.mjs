// One hypothetical contract held to financial settlement. Costs are totals per contract.
export function price({ fair, bid, ask, fee, slip, size }) {
  if (size !== 'micro' && size !== 'standard') throw new RangeError('Choose micro or standard')
  if (!Number.isSafeInteger(bid) || !Number.isSafeInteger(ask) || bid >= ask) {
    throw new RangeError('Use whole-point quotes with bid below ask')
  }
  if (!Number.isFinite(fair)) throw new RangeError('Enter a finite settlement estimate')

  // One millionth of a point on a Micro is $0.0000001. Count these units so
  // an exact tie cannot become a positive edge through floating-point noise.
  const scale = 1_000_000
  const units = size === 'micro' ? 1 : 100
  for (const cost of [fee, slip]) {
    if (!Number.isFinite(cost) || cost < 0 || Math.round(cost * scale) / scale !== cost) {
      throw new RangeError('Use nonnegative costs with up to six decimals')
    }
  }
  const perPoint = scale * units
  const value = Math.round(fair * scale) * units
  const costs = Math.round(fee * scale) * 10 + Math.round(slip * scale) * units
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
