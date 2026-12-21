// Rotation with a fixed historical ridge fit. Update minutes, starters, box rates
// and continuity from completed games. No injury edition means no status override.
const decay=(date,start)=>2**((Date.parse(date)-Date.parse(start))/(86400000*180))
// Match date.toordinal() in the private Python seed.
export const ordinal=date=>Date.parse(date)/86400000+719163

function observe(game,start,players,recent,league,dates) {
  const factor=decay(game.date,start)
  const day=ordinal(game.date)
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
      const normalized=m*240/minutes
      if(dates){
        if(p.team!==code)p.since=day
        p.appearances??=[]
        if(m>0){
          p.appearances.push([normalized,starter])
          if(p.appearances.length>14)p.appearances.shift()
        }
      }
      p.team=code
      players.set(id,p)
      const v=[m,...stats.slice(0,10),valid?m:0,valid?stats[10]:0]
      for(let i=0;i<13;i++) {
        p.totals[i]+=factor*v[i]
        if(i<11) league[i]+=v[i]
      }
      lineup.push([id,normalized,starter])
    }
    recent[code].push(lineup)
    if(recent[code].length>14) recent[code].shift()
    if(dates){
      dates[code].push(day)
      if(dates[code].length>14)dates[code].shift()
    }
  }
}

export const load={Out:0,Doubtful:.15,Questionable:.5,Probable:.9,Available:1}
const identity=name=>name.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[.’' -]/g,'')

// Restrict the news adjustment to players in this team's current minutes pool.
export function statuses(code,ids,{names,injuries}) {
  const byName=new Map()
  for(const id of ids){
    if(!names[id])continue
    const key=identity(names[id])
    byName.set(key,byName.has(key)?null:id)
  }
  const status=new Map()
  for(const row of injuries.rows){
    if(row.code!==code)continue
    const id=byName.get(identity(row.name))
    if(id)status.set(id,status.has(id)?null:row.status)
  }
  return status
}

// A confirmed five replaces the historical starter bonus. A projection cannot
// clear an injury. Ambiguous names and partial starting fives get no bonus.
function adjust(code,minutes,games,news) {
  const {lineups,coverage}=news
  const lineup=lineups.teams[code]
  const five=lineup?.confirmed && lineup.starters.every(id=>minutes.has(id))
  const status=statuses(code,minutes.keys(),news)
  const weights=new Map(minutes)
  if(five){
    for(let lag=0;lag<games.length;lag++){
      for(const [id,m,started] of games.at(-1-lag)){
        if(m>0 && weights.has(id))
          weights.set(id,weights.get(id)+4*2**(-lag/5)*(Number(lineup.starters.includes(id))-started))
      }
    }
  }
  let applied=0,inactive=0
  for(const [id,w] of weights){
    if(lineup?.confirmed && lineup.inactive.includes(id)){
      weights.delete(id)
      inactive++
    }else if(status.get(id) && !(lineup?.confirmed && lineup.starters.includes(id))){
      const factor=load[status.get(id)]
      if(factor===0)weights.delete(id)
      else weights.set(id,w*factor)
      applied++
    }
  }
  const fallback=weights.size<5
  coverage[code]={lineup:lineup?.confirmed?'confirmed':lineup?'expected':'missing',
    usedFive:!!five && !fallback,applied:fallback?0:applied,inactive:fallback?0:inactive,fallback}
  return fallback?minutes:weights
}

function production(code,games,players,league,news) {
  let minutes=new Map()
  for(let lag=0;lag<games.length;lag++) {
    for(const [id,m,starter] of games.at(-1-lag)) {
      if(m>0 && players.get(id).team===code)
        minutes.set(id,(minutes.get(id)??0)+2**(-lag/5)*(m+4*starter))
    }
  }
  if(minutes.size<5) throw new Error('Insufficient active rotation')
  if(news)minutes=adjust(code,minutes,games,news)
  return profile(minutes,games,players,league)
}

// Normalize a fresh map of positive minute weights to 240 with a 48-minute cap.
export function profile(minutes,games,players,league) {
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

export function matchup(a,b,{venue,rest},weights) {
  const x=[1,venue,rest,...a,...b,attack(a),attack(b),
    (a[7]-8)*(b[9]-14),(a[9]-14)*(b[7]-8),
    (a[4]-11)*(b[5]-33),(a[5]-33)*(b[4]-11),
    (a[1]-a[3]-52)*(b[8]-5),(a[8]-5)*(b[1]-b[3]-52)]
  return x.reduce((s,v,i)=>s+weights[i]*v,0)
}

export function history(seed,issue,games,depth) {
  const {start,teams}=issue
  if(start<seed.start || games.length+seed.games!==issue.seasonGames ||
     games.some(g=>g.date<seed.start || g.date>=start))
    throw new Error('Player history cutoff mismatch')
  const factor=decay(seed.start,start)
  const league=seed.league.slice()
  const players=new Map()
  for(const [id,[team,effect,...values]] of Object.entries(seed.players)){
    const p={team,effect,totals:values.map(v=>v*factor)}
    if(depth){
      p.since=depth.since[id]
      p.appearances=depth.appearances[id]?.slice()??[]
    }
    players.set(+id,p)
  }
  const recent={}
  const dates=depth?{}:null
  for(const {code} of teams){
    recent[code]=seed.recent[code].slice()
    if(depth)dates[code]=depth.dates[code].slice()
  }
  for(const game of games.slice().sort((a,b)=>a.date.localeCompare(b.date)))
    observe(game,start,players,recent,league,dates)
  return {players,recent,league,dates}
}

export function rotation(seed,issue,games,news,excess) {
  const {start,teams}=issue
  const {players,recent,league}=history(seed,issue,games)
  const box={}, result={7:{},28:{},today:{7:{},28:{}}}
  for(const {code} of teams) box[code]=production(code,recent[code],players,league)
  const today={...box}
  if(news)for(const t of teams)if(t[7].fixtures.some(f=>f.date===start))
    today[t.code]=production(t.code,recent[t.code],players,league,news)
  for(const n of [7,28]) for(const t of teams) {
    let estimate=0,current=0
    if(excess)excess[n][t.code]={Rotation:0,Depth:0,NoMoves:0}
    for(const f of t[n].fixtures){
      const profiles=f.date===start?today:box
      const value=matchup(profiles[t.code],profiles[f.opp],f,seed.weights[n])
      estimate+=value
      if(excess && f.date>=excess[n].date)excess[n][t.code].Rotation+=value
      if(f.date===start)current=value
    }
    if(!Number.isFinite(estimate)) throw new Error('Invalid rotation estimate')
    result[n][t.code]=estimate
    result.today[n][t.code]=current
  }
  return result
}
