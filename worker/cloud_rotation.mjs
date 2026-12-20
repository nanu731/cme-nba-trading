// Rotation with a fixed historical ridge fit. Update minutes, starters, box rates
// and continuity from completed games. No injury edition means no status override.
const decay=(date,start)=>2**((Date.parse(date)-Date.parse(start))/(86400000*180))

function observe(game,start,players,recent,league) {
  const factor=decay(game.date,start)
  const seen=new Set()
  for(const side of ['home','away']) {
    const code=game[side], rows=game.players[side]
    let minutes=0, pm=0, points=0
    for(const row of rows) {
      const [id,m,starter,pts]=row
      if(row.length!==14 || !row.every(Number.isFinite) || !Number.isSafeInteger(id) ||
         id<=0 || seen.has(id) || m<0 || ![0,1].includes(starter))
        throw new Error('Invalid rotation participant')
      seen.add(id)
      minutes+=m
      pm+=row[13]
      points+=pts
    }
    const margin=game.h.pts-game.a.pts
    if(!(minutes>0) || points!==(side==='home'?game.h:game.a).pts)
      throw new Error('Incomplete rotation box')
    const valid=pm===(side==='home'?5:-5)*margin
    const lineup=[]
    for(const [id,m,starter,...stats] of rows) {
      const p=players.get(id)??{effect:0, totals:Array(13).fill(0)}
      p.team=code
      players.set(id,p)
      const v=[m,...stats.slice(0,10),valid?m:0,valid?stats[10]:0]
      for(let i=0;i<13;i++) {
        p.totals[i]+=factor*v[i]
        if(i<11) league[i]+=v[i]
      }
      lineup.push([id,m*240/minutes,starter])
    }
    recent[code].push(lineup)
    if(recent[code].length>14) recent[code].shift()
  }
}

function production(code,games,players,league) {
  const minutes=new Map()
  for(let lag=0;lag<games.length;lag++) {
    for(const [id,m,starter] of games.at(-1-lag)) {
      if(m>0 && players.get(id).team===code)
        minutes.set(id,(minutes.get(id)??0)+2**(-lag/5)*(m+4*starter))
    }
  }
  if(minutes.size<5) throw new Error('Insufficient active rotation')
  let left=240
  let active=[...minutes]
  while(active.length) {
    const sum=active.reduce((s,[,w])=>s+w,0)
    const available=left
    const next=[]
    for(const [id,w] of active) {
      const projected=available*w/sum
      minutes.set(id,Math.min(48,projected))
      if(projected>48) left-=48
      else next.push([id,w])
    }
    if(next.length===active.length) break
    active=next
  }

  const box=Array(13).fill(0)
  for(const [id,m] of minutes) {
    const {totals:t,effect}=players.get(id)
    for(let i=0;i<10;i++) box[i]+=m*(t[i+1]+300*league[i+1]/league[0])/(t[0]+300)
    box[10]+=m*t[12]/(t[11]+600)
    box[11]+=m*effect
  }
  const top=new Set([...minutes].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([id])=>id))
  for(const game of games) {
    const overlap=game.filter(([id,,starter])=>starter && top.has(id)).length
    box[12]+=overlap*(overlap-1)/(20*games.length)
  }
  return box
}

const attack=x=>x[0]-1.1*x[1]-.88*x[2]

function matchup(a,b,{venue,rest},weights) {
  const x=[1,venue,rest,...a,...b,attack(a),attack(b),
    (a[7]-8)*(b[9]-14),(a[9]-14)*(b[7]-8),
    (a[4]-11)*(b[5]-33),(a[5]-33)*(b[4]-11),
    (a[1]-a[3]-52)*(b[8]-5),(a[8]-5)*(b[1]-b[3]-52)]
  return x.reduce((s,v,i)=>s+weights[i]*v,0)
}

export function rotation(seed,issue,games) {
  const {start,teams}=issue
  if(start<seed.start || games.length+seed.games!==issue.seasonGames ||
     games.some(g=>g.date<seed.start || g.date>=start))
    throw new Error('Player history cutoff mismatch')
  const factor=decay(seed.start,start)
  const league=seed.league.slice()
  const players=new Map()
  for(const [id,[team,effect,...values]] of Object.entries(seed.players))
    players.set(+id,{team,effect,totals:values.map(v=>v*factor)})
  const recent={}
  for(const t of teams) recent[t.code]=seed.recent[t.code].slice()
  for(const game of games.slice().sort((a,b)=>a.date.localeCompare(b.date)))
    observe(game,start,players,recent,league)
  const box={}, result={7:{},28:{}}
  for(const {code} of teams) box[code]=production(code,recent[code],players,league)
  for(const n of [7,28]) for(const t of teams) {
    const estimate=t[n].fixtures.reduce((sum,f)=>
      sum+matchup(box[t.code],box[f.opp],f,seed.weights[n]),0)
    if(!Number.isFinite(estimate)) throw new Error('Invalid rotation estimate')
    result[n][t.code]=estimate
  }
  return result
}
